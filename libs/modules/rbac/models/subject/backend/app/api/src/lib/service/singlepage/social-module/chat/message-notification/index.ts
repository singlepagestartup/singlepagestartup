import { z } from "zod";
import { v5 as uuidV5 } from "uuid";
import { recipientSockets } from "@sps/shared-backend-api";
import { internationalization } from "@sps/shared-configuration";
import {
  AWS_SES_FROM_EMAIL,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import type { IModel as Notification } from "@sps/notification/models/notification/sdk/model";
import type { Service as SubjectService } from "../../../index";

interface IRecipient {
  subjectId: string;
  profileId: string;
  chatId: string;
  threadId: string;
  messageId: string;
}

const recipientSchema = z.object({
  subjectId: z.uuid(),
  profileId: z.uuid(),
  messageId: z.uuid(),
  chatId: z.uuid(),
  threadId: z.uuid(),
});

export class MessageNotification {
  constructor(
    private readonly subject: SubjectService,
    private readonly sockets: Pick<
      typeof recipientSockets,
      "send"
    > = recipientSockets,
    private readonly sender = AWS_SES_FROM_EMAIL,
  ) {}

  async deliver(recipient: IRecipient): Promise<void> {
    const { messageId, subjectId, chatId, threadId } = recipient;
    const id = uuidV5(`chat-message:${subjectId}`, messageId);
    const {
      notification,
      topic,
      template,
      topicsToNotifications,
      notificationsToTemplates,
    } = this.subject.modules.notification;
    // Commit the waiting notice first. A browser connecting during routing
    // either sees it on subscription or receives the live send below.
    await notification.createDelivery({
      id,
      variant: "in-app",
      status: "new",
      reciever: subjectId,
      sourceSystemId: messageId,
      data: { chatId, threadId, profileId: recipient.profileId },
    });
    const queued = await notification.withDeliveryLock(id, async () => {
      const current = await notification.findById({ id });
      if (!current || current.status !== "new") return false;
      if (current.variant !== "in-app") return true;
      const waiting = await this.sendInApp(current, subjectId);
      if (!waiting) return false;
      if (!this.sender) return false;
      const email =
        await this.subject.module.subjectsToIdentities.notificationEmail(
          subjectId,
        );
      if (!email) return false;

      const [topics, templates] = await Promise.all([
        topic.find({
          params: {
            filters: {
              and: [{ column: "slug", method: "eq", value: "information" }],
            },
            limit: 1,
          },
        }),
        template.find({
          params: {
            filters: {
              and: [
                { column: "slug", method: "eq", value: "chat-message-email" },
                { column: "variant", method: "eq", value: "content-email" },
              ],
            },
            limit: 1,
          },
        }),
      ]);
      if (!topics[0] || !templates[0]) return false;
      if (!(await this.subject.messageDelivery.canNotifyHuman(waiting))) {
        await notification.update({ id, data: { status: "cancelled" } });
        return false;
      }
      const path = `/${internationalization.defaultLanguage.code}/social/chats/${waiting.chatId}/threads/${waiting.threadId}`;
      const url = new URL(path, NEXT_PUBLIC_HOST_SERVICE_URL).toString();
      await notification.update({
        id,
        data: {
          variant: "default",
          reciever: email,
          sourceSystemId: null,
          data: { url },
        },
      });
      await notificationsToTemplates.findOrCreate({
        data: { notificationId: id, templateId: templates[0].id },
      });
      await topicsToNotifications.findOrCreate({
        data: { notificationId: id, topicId: topics[0].id },
      });
      return true;
    });
    if (queued) {
      // The delivery worker uses the same ID and provider receipts on retry.
      await notification.send({ id });
    }
  }

  // Return the authorized destination only while it is still waiting for a
  // browser. The caller holds this notification's delivery lock.
  private async sendInApp(current: Notification, subjectId: string) {
    const notification = this.subject.modules.notification.notification;
    const recipient = recipientSchema.safeParse({
      ...current.data,
      subjectId,
      messageId: current.sourceSystemId,
    }).data;
    if (
      !recipient ||
      current.reciever !== subjectId ||
      uuidV5(`chat-message:${subjectId}`, recipient.messageId) !== current.id ||
      !(await this.subject.messageDelivery.canNotifyHuman(recipient))
    ) {
      await notification.update({
        id: current.id,
        data: { status: "cancelled" },
      });
      return;
    }
    const delivered = await this.sockets.send(subjectId, {
      slug: "chat-message",
      subjectId,
      messageId: recipient.messageId,
      chatId: recipient.chatId,
      threadId: recipient.threadId,
    });
    if (delivered) {
      await notification.update({ id: current.id, data: { status: "sent" } });
      return;
    }
    return recipient;
  }

  async resume(subjectId: string) {
    const notification = this.subject.modules.notification.notification;
    let after: string | undefined;
    const batch = 50;
    while (true) {
      const waiting = await notification.find({
        params: {
          filters: {
            and: [
              { column: "reciever", method: "eq", value: subjectId },
              { column: "variant", method: "eq", value: "in-app" },
              { column: "status", method: "eq", value: "new" },
              ...(after
                ? [{ column: "id", method: "gt" as const, value: after }]
                : []),
            ],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
          limit: batch,
        },
      });
      for (const { id } of waiting) {
        const finished = await notification.withDeliveryLock(id, async () => {
          const current = await notification.findById({ id });
          if (
            !current ||
            current.reciever !== subjectId ||
            current.variant !== "in-app" ||
            current.status !== "new"
          )
            return true;
          return !(await this.sendInApp(current, subjectId));
        });
        if (!finished) return;
      }
      if (waiting.length < batch) return;
      after = waiting[waiting.length - 1].id;
    }
  }
}
