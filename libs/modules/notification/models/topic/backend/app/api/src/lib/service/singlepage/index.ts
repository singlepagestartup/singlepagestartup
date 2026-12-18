import { createModule } from "../module";
import { createModules } from "@sps/notification/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { Service as BoundedDelivery } from "../startup/bounded-delivery";
import type { ISendBoundedNotification } from "./bounded-delivery";
import { injectFromBase, injectable } from "inversify";
import { logger } from "@sps/backend-utils";
import { consistencyContext, CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/topic/backend/repository/database";
import { createHash, randomUUID } from "node:crypto";
import { v5 } from "uuid";
import { insertSchema as notificationInsertSchema } from "@sps/notification/models/notification/sdk/model";

export interface ICreateForDelivery {
  topicId: string;
  templateId: string;
  eventKey?: string;
  notification: Record<string, unknown>;
}

const deliveryFields = notificationInsertSchema.pick({
  reciever: true,
  variant: true,
  title: true,
  data: true,
  attachments: true,
  sendAfter: true,
});

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  async createForDelivery(props: ICreateForDelivery) {
    const variant = props.notification.variant ?? "default";
    const date = props.notification.sendAfter;
    const values = deliveryFields.parse({
      ...props.notification,
      variant,
      sendAfter: typeof date === "string" ? new Date(date) : date,
    });
    if (!values.reciever.trim() || variant === "in-app") {
      throw new Error(
        "Validation error. External notification requires a recipient and delivery variant",
      );
    }
    if (props.eventKey !== undefined && !props.eventKey.trim()) {
      throw new Error("Validation error. Notification event key is empty");
    }
    let id: string = randomUUID();
    let requestDigest: string | undefined;
    if (props.eventKey) {
      const scope = JSON.stringify([
        "notification-topic-delivery",
        props.topicId,
        props.templateId,
        values.variant,
        values.reciever,
        props.eventKey,
      ]);
      id = v5(scope, v5.URL);
      const serialized = JSON.stringify(values, (_key, value: unknown) => {
        if (value && typeof value === "object" && !Array.isArray(value)) {
          const record = value as Record<string, unknown>;
          return Object.fromEntries(
            Object.keys(record)
              .sort()
              .map((key) => [key, record[key]]),
          );
        }
        return value;
      });
      requestDigest = createHash("sha256").update(serialized).digest("hex");
    }

    const { notification, topicsToNotifications } = this.module;
    return notification.withDeliveryLock(id, async () => {
      const saved = await notification.createDelivery({ id, ...values });
      if (!saved) {
        throw new Error("Internal error. Notification could not be saved");
      }
      await notification.module.notificationsToTemplates.findOrCreate({
        data: { notificationId: id, templateId: props.templateId },
      });
      await topicsToNotifications.findOrCreate({
        data: { notificationId: id, topicId: props.topicId },
      });
      await notification.enqueueDelivery(id, requestDigest);
      return saved;
    });
  }

  async queueConversationReply(input: {
    messageId: string;
    destination: { provider: "telegram"; account: string };
    description?: string | null;
    label?: string;
    interaction?: Record<string, unknown> | null;
    thread?: { sourceSystemId?: string | null };
    fileIds: string[];
    publicFiles?: string[];
    nativePlacement?: { chatId: string; threadId: string };
  }) {
    const notification = this.module.notification;
    const [topics, templates] = await Promise.all([
      this.find({
        params: {
          limit: 1,
          filters: {
            and: [{ column: "slug", method: "eq", value: "information" }],
          },
        },
      }),
      notification.module.template.find({
        params: {
          limit: 1,
          filters: {
            and: [
              {
                column: "variant",
                method: "eq",
                value: `generate-${input.destination.provider}-social-module-message-created`,
              },
            ],
          },
        },
      }),
    ]);
    if (!topics[0] || !templates[0]) {
      return false;
    }
    const { account } = input.destination;
    const queued = await notification.createDelivery({
      id: input.messageId,
      reciever: account,
      attachments: [
        ...[...new Set(input.publicFiles)].map((url) => ({
          type: "image",
          url,
        })),
        ...[...new Set(input.fileIds)].map((id) =>
          notification.telegramDocument(input.messageId, account, id),
        ),
      ],
      data: {
        ...(input.thread?.sourceSystemId && { telegramTopicRequired: true }),
        socialModule: {
          ...(input.nativePlacement && { placement: input.nativePlacement }),
          message: {
            description: [input.label, input.description]
              .filter(Boolean)
              .join("\n\n"),
            interaction: input.interaction,
          },
          thread: input.thread,
        },
      },
    });
    if (
      !queued ||
      queued.reciever !== account ||
      (queued.data?.socialModule?.thread?.sourceSystemId || null) !==
        (input.thread?.sourceSystemId || null)
    ) {
      throw new Error(
        "Conflict error. The chat notification could not be queued",
      );
    }
    await notification.module.notificationsToTemplates.findOrCreate({
      data: { notificationId: queued.id, templateId: templates[0].id },
    });
    await this.module.topicsToNotifications.findOrCreate({
      data: { notificationId: queued.id, topicId: topics[0].id },
    });

    // An SDK reader in send() must be able to see both committed relations.
    // sendPending also picks up the row if the process stops after commit.
    const dispatch = async () => {
      try {
        await notification.send({ id: queued.id });
      } catch {
        logger.warn({
          event: "notification.conversation.dispatch-failed",
          notificationId: queued.id,
        });
      }
    };
    const transaction = consistencyContext.getStore();
    if (transaction?.database) {
      transaction.commitEffects?.push(dispatch);
    } else {
      await dispatch();
    }
    return true;
  }

  async sendBounded(props: ISendBoundedNotification) {
    const delivery = new BoundedDelivery(this.module.notification);
    const result = await delivery.execute(props);
    return result;
  }
}
