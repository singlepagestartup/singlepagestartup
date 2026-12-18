import { getNotificationTemplateChannel } from "@sps/backend-utils";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { consistencyContext } from "@sps/shared-backend-api";
import type { IModel as INotification } from "@sps/notification/models/notification/sdk/model";
import type { Service as Subject } from ".";

export interface IExecuteProps {
  subjectId: string;
  data: {
    eventKey?: string;
    notification: {
      topic: { slug: string };
      template: { id: string };
      notification: Partial<INotification>;
    };
    fileStorage?: { files?: { file: string }[] };
    social?: { chat?: { id: string } };
  };
}

export class Service {
  constructor(private readonly subject: Subject) {}

  async execute({ subjectId, data }: IExecuteProps) {
    const links = await this.subject.module.subjectsToIdentities.find({
      params: {
        filters: {
          and: [{ column: "subjectId", method: "eq", value: subjectId }],
        },
      },
    });
    if (!links?.length) {
      return null;
    }
    const identities = await this.subject.module.identity.find({
      params: {
        filters: {
          and: [
            {
              column: "id",
              method: "inArray",
              value: links.map((link) => link.identityId),
            },
          ],
        },
      },
    });
    if (!identities?.length) {
      throw new Error("Not Found error. No identities found");
    }

    const input = data?.notification;
    if (!input?.topic?.slug || !input.template?.id || !input.notification) {
      throw new Error(
        "Validation error. Notification topic, template and content are required",
      );
    }
    if (
      data.eventKey !== undefined &&
      (typeof data.eventKey !== "string" || !data.eventKey.trim())
    ) {
      throw new Error(
        "Validation error. Notification event key must be a nonempty string",
      );
    }

    const { notification, topic, template } = this.subject.modules.notification;
    const [topics, savedTemplate] = await Promise.all([
      topic.find({
        params: {
          limit: 1,
          filters: {
            and: [{ column: "slug", method: "eq", value: input.topic.slug }],
          },
        },
      }),
      template.findById({ id: input.template.id }),
    ]);
    const savedTopic = topics[0];
    if (!savedTopic || !savedTemplate) {
      throw new Error(
        "Not Found error. Notification topic or template not found",
      );
    }

    const method = getNotificationTemplateChannel(savedTemplate.variant);
    const recipients = new Set<string>();
    if (method === "email") {
      for (const identity of identities) {
        if (identity.email) {
          recipients.add(identity.email);
        }
      }
    } else if (method === "telegram") {
      const chatId = data.social?.chat?.id;
      const chat = chatId
        ? await this.subject.modules.social.chat.findById({ id: chatId })
        : null;
      if (chat?.sourceSystemId?.startsWith("-")) {
        recipients.add(chat.sourceSystemId);
      } else {
        for (const identity of identities) {
          if (identity.provider === "telegram" && identity.account) {
            recipients.add(identity.account);
          }
        }
      }
    }

    const attachments = data.fileStorage?.files?.map(({ file }) => ({
      type: "image",
      url: `${NEXT_PUBLIC_API_SERVICE_URL}/public${file}`,
    }));
    const eventKey =
      data.eventKey && JSON.stringify(["subject", subjectId, data.eventKey]);
    const notifications: INotification[] = [];
    for (const receiver of recipients) {
      const saved = await topic.createForDelivery({
        topicId: savedTopic.id,
        templateId: savedTemplate.id,
        eventKey,
        notification: {
          ...input.notification,
          reciever: receiver,
          attachments,
        },
      });
      const sent = consistencyContext.getStore()?.database
        ? saved
        : await notification.send({ id: saved.id });
      if (sent) {
        notifications.push(sent);
      }
    }
    return { notificationService: { notifications } };
  }
}
