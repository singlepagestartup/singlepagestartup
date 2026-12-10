import { createModule } from "../module";
import { createModules } from "@sps/notification/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { Service as BoundedDelivery } from "../startup/bounded-delivery";
import type { ISendBoundedNotification } from "./bounded-delivery";
import { injectFromBase, injectable } from "inversify";
import { logger } from "@sps/backend-utils";
import { consistencyContext, CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/notification/models/topic/backend/repository/database";

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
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
