import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { orderCheckoutTelegramInteraction } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as SubjectService } from "../../index";
import { criteria } from "./utils";
import { customerWorkAttachments } from "./media";

const telegramStorefrontChatIdKey = "telegramStorefrontChatId";

async function ownsTelegramAccount(
  subject: SubjectService,
  customerId: string,
  account: string,
) {
  if (!/^[1-9]\d*$/.test(account)) {
    return false;
  }
  const identities = await subject.module.identity.find(
    criteria({ provider: "telegram", account }),
  );
  const [identity] = identities;
  if (identities.length !== 1 || identity.usage === "outbound_api") {
    return false;
  }
  const [owner] = await subject.module.subjectsToIdentities.find(
    criteria({ subjectId: customerId, identityId: identity.id }),
  );
  return Boolean(owner);
}

export async function bindTelegramCustomerWorkThread(
  subject: SubjectService,
  input: {
    customerId: string;
    chatId: string;
    threadId: string;
    telegramChatId: string;
  },
) {
  const { social } = subject.modules;
  const placement = await social.chatsToCrmModuleTasks.forThread(
    input.threadId,
    input.chatId,
  );
  const task =
    placement &&
    (await subject.modules.crm.task.findById({
      id: placement.crmModuleTaskId,
    }));
  if (
    task?.customerId !== input.customerId ||
    !(await ownsTelegramAccount(
      subject,
      input.customerId,
      input.telegramChatId,
    ))
  ) {
    throw new Error("Forbidden error. Telegram conversation is unavailable");
  }
  const thread = await social.thread.findById({ id: input.threadId });
  if (!thread) {
    throw new Error("Not Found error. Telegram conversation is unavailable");
  }
  const metadata = thread.metadata ?? {};
  if (metadata[telegramStorefrontChatIdKey] === input.telegramChatId) {
    return;
  }
  await social.thread.update({
    id: thread.id,
    data: {
      metadata: {
        ...metadata,
        [telegramStorefrontChatIdKey]: input.telegramChatId,
      },
    },
  });
}

export async function telegramCustomerWorkDestination(
  subject: SubjectService,
  input: { customerId: string; chatId: string; threadId: string },
) {
  const { social } = subject.modules;
  const chat = await social.chat.findById({ id: input.chatId });
  if (!chat) {
    return;
  }
  if (chat.variant === "telegram") {
    const account = chat.sourceSystemId;
    if (
      account &&
      (await ownsTelegramAccount(subject, input.customerId, account))
    ) {
      return { account, nativeTopic: true as const };
    }
    return;
  }

  const thread = await social.thread.findById({ id: input.threadId });
  const account: unknown = thread?.metadata?.[telegramStorefrontChatIdKey];
  if (typeof account !== "string") {
    return;
  }
  const placement = await social.chatsToCrmModuleTasks.forThread(
    input.threadId,
    input.chatId,
  );
  const task =
    placement &&
    (await subject.modules.crm.task.findById({
      id: placement.crmModuleTaskId,
    }));
  if (
    task?.customerId === input.customerId &&
    (await ownsTelegramAccount(subject, input.customerId, account))
  ) {
    const title = thread?.title?.trim() || chat.title?.trim();
    const reference = task.orderId
      ? `Заказ / Order ${task.orderId.slice(-8)}`
      : `Консультация / Consultation ${task.id.slice(-8)}`;
    return {
      account,
      nativeTopic: false as const,
      label: title ? `${reference} · ${title}` : reference,
    };
  }
  return;
}

export class Service {
  constructor(private readonly subject: SubjectService) {}

  async queue(input: {
    customerId: string;
    chatId: string;
    threadId: string;
    message: Message;
    documentId?: string;
  }) {
    const { notification, social } = this.subject.modules;
    const destination = await telegramCustomerWorkDestination(
      this.subject,
      input,
    );
    if (!destination) {
      return;
    }
    const [templates, topics] = await Promise.all([
      notification.template.find(
        criteria({
          variant: "generate-telegram-social-module-message-created",
        }),
      ),
      notification.topic.find(criteria({ slug: "information" })),
    ]);
    if (!templates[0] || !topics[0]) {
      return;
    }
    const thread = destination.nativeTopic
      ? await social.thread.findById({ id: input.threadId })
      : undefined;
    const description = destination.nativeTopic
      ? input.message.description
      : [destination.label, input.message.description]
          .filter(Boolean)
          .join("\n\n");
    const notificationId = input.message.id;
    const fileIds = customerWorkAttachments(input.message).map(({ id }) => id);
    if (input.documentId) {
      fileIds.unshift(input.documentId);
    }
    const attachments = [...new Set(fileIds)].map((id) =>
      notification.notification.telegramDocument(
        notificationId,
        destination.account,
        id,
      ),
    );
    const queued = await notification.notification.createDelivery({
      id: notificationId,
      reciever: destination.account,
      attachments,
      data: {
        socialModule: {
          message: {
            description,
            interaction:
              orderCheckoutTelegramInteraction(input.message) ??
              input.message.interaction,
          },
          thread,
        },
      },
    });
    if (!queued) {
      throw new Error(
        "Conflict error. The chat notification could not be queued",
      );
    }
    await notification.notificationsToTemplates.findOrCreate({
      data: { notificationId: queued.id, templateId: templates[0].id },
    });
    await notification.topicsToNotifications.findOrCreate({
      data: { notificationId: queued.id, topicId: topics[0].id },
    });
  }
}
