import { createHash } from "node:crypto";
import { GrammyError } from "grammy";
import type { Service as NotificationService } from "@sps/notification/models/notification/backend/app/api/src/lib/service";
import {
  isConfirmedDeliveryRejection,
  type IDeliveryProgress,
} from "@sps/notification/models/notification/backend/app/api/src/lib/service/singlepage/delivery";
import type { IModel as ITemplate } from "@sps/notification/models/template/sdk/model";
import { api as topicsToNotificationsApi } from "@sps/notification/relations/topics-to-notifications/sdk/server";
import { api as notificationsToTemplatesApi } from "@sps/notification/relations/notifications-to-templates/sdk/server";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { getNotificationTemplateChannel, logger } from "@sps/backend-utils";

export interface ISendBoundedNotification {
  key: string;
  recipientKey: string;
  method: "email" | "telegram";
  receiver: string;
  topicId: string;
  template: ITemplate;
  data: Record<string, unknown>;
  expiresAt: number;
}

// The caller holds a Broadcast lease across delivery. All channels for a
// recipient share a notification ID and a persisted three-attempt budget.
export class Service {
  constructor(
    private readonly notification: Pick<
      NotificationService,
      "findById" | "createDelivery" | "updateDelivery" | "provider"
    >,
  ) {}

  async execute(props: ISendBoundedNotification) {
    const digest = createHash("sha256")
      .update(`${props.key}:${props.recipientKey}`)
      .digest("hex");
    const id = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(16, 20)}-${digest.slice(20, 32)}`;
    const previous = await this.notification.findById({ id });
    if (previous?.status === "sent") {
      return { id, status: "sent" };
    }
    if (previous?.status === "requires_reconciliation") {
      return { id, status: previous.status };
    }
    if (previous?.status === "sending") {
      const status = "requires_reconciliation";
      await this.notification.updateDelivery({ id, data: { status } });
      return { id, status };
    }
    const attempts = Number(previous?.data?.attempts) || 0;
    if (attempts >= 3 || Date.now() > props.expiresAt) {
      return { id, status: "error" };
    }
    if (
      getNotificationTemplateChannel(props.template.variant) !== props.method
    ) {
      throw new Error(
        "Configuration error. Template does not match delivery channel",
      );
    }
    const data = { ...props.data, attempts: attempts + 1 };
    const values = {
      variant: `bounded-${props.method}`,
      status: "error",
      title: props.template.title,
      reciever: props.receiver,
      data,
    };
    if (!previous) {
      await this.notification.createDelivery({ id, ...values });
    } else {
      await this.notification.updateDelivery({ id, data: values });
    }

    let dispatched = false;
    const sendTracked = async <T>(send: () => Promise<T>) => {
      const saved = await this.notification.updateDelivery({
        id,
        data: { status: "sending" },
      });
      if (!saved) {
        throw new Error(
          "Internal error. Notification delivery could not start",
        );
      }
      dispatched = true;
      try {
        const result = await send();
        return result;
      } catch (error) {
        if (isConfirmedDeliveryRejection(error)) {
          dispatched = false;
        }
        throw error;
      }
    };
    const delivery: IDeliveryProgress = {
      verifyContent: async () => {},
      email: sendTracked,
      telegram: (previous, method, payload, signal) =>
        sendTracked(async () => {
          const response = await previous(method, payload, signal);
          if (!response.ok) {
            throw new GrammyError(
              "Notification delivery rejected",
              response,
              method,
              payload,
            );
          }
          return response;
        }),
    };
    try {
      await this.linkTopic(id, props.topicId);
      await this.linkTemplate(id, props.template.id);
      const provider = props.method === "email" ? "Amazon SES" : "Telegram";
      const result = await this.notification.provider({
        id,
        method: props.method,
        provider,
        template: props.template,
        timeoutMs: 5000,
        singleMessage: true,
        delivery,
      });
      return { id, status: result.status };
    } catch {
      logger.warn({
        event: "notification.delivery-failed",
        transport: props.method,
        notificationId: id,
      });
      const current = await this.notification.findById({ id });
      if (current?.status === "sent") {
        return { id, status: current.status };
      }
      const status = dispatched ? "requires_reconciliation" : "error";
      await this.notification.updateDelivery({ id, data: { status } });
      return { id, status };
    }
  }

  private options() {
    if (!RBAC_SECRET_KEY) {
      throw new Error(
        "Configuration error. Notification service credential is missing",
      );
    }
    return {
      headers: {
        "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY,
        "Cache-Control": "no-store",
      },
      signal: AbortSignal.timeout(5000),
      redirect: "error" as const,
    };
  }

  private async linkTopic(notificationId: string, topicId: string) {
    const links = await topicsToNotificationsApi.find({
      params: {
        limit: 1,
        filters: {
          and: [
            { column: "notificationId", method: "eq", value: notificationId },
            { column: "topicId", method: "eq", value: topicId },
          ],
        },
      },
      options: this.options(),
    });
    if (!links?.length) {
      await topicsToNotificationsApi.create({
        data: { notificationId, topicId },
        options: this.options(),
      });
    }
  }

  private async linkTemplate(notificationId: string, templateId: string) {
    const links = await notificationsToTemplatesApi.find({
      params: {
        limit: 1,
        filters: {
          and: [
            { column: "notificationId", method: "eq", value: notificationId },
            { column: "templateId", method: "eq", value: templateId },
          ],
        },
      },
      options: this.options(),
    });
    if (!links?.length) {
      await notificationsToTemplatesApi.create({
        data: { notificationId, templateId },
        options: this.options(),
      });
    }
  }
}
