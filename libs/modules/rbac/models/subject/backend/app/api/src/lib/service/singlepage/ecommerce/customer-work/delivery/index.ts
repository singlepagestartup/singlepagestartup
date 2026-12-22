import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { SUPPORT_THREAD_VARIANT } from "@sps/social/models/thread/sdk/model";
import { readCustomerWorkRatePrompt } from "@sps/rbac/models/subject/sdk/model";
import { orderCheckoutTelegramInteraction } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { Service as SubjectService } from "../../../index";
import { criteria, inIds } from "../utils";
import { customerWorkAttachments } from "../media";

const telegramStorefrontChatIdKey = "telegramStorefrontChatId";

async function taskForDelivery(
  subject: SubjectService,
  scope: { chatId: string; threadId: string },
  variant: string,
) {
  if (variant === SUPPORT_THREAD_VARIANT) {
    const support = await subject.customerWork.orderSupport.taskForThread(
      scope.threadId,
      scope.chatId,
    );
    return support?.task;
  }
  const link = await subject.modules.social.chatsToCrmModuleTasks.forThread(
    scope.threadId,
    scope.chatId,
  );
  if (link) {
    return subject.modules.crm.task.findById({ id: link.crmModuleTaskId });
  }
  return undefined;
}

export async function ownsTelegramAccount(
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
  const owners = await subject.module.subjectsToIdentities.find(
    criteria({ identityId: identity.id }),
  );
  const subjects = new Set(
    owners
      .filter((row) => row.variant !== "hidden")
      .map((row) => row.subjectId),
  );
  return subjects.size === 1 && subjects.has(customerId);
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
  const thread = await social.thread.findById({ id: input.threadId });
  if (!thread) {
    throw new Error("Not Found error. Telegram conversation is unavailable");
  }
  const task = await taskForDelivery(subject, input, thread.variant);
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
  if (!thread) {
    return;
  }
  let account: unknown = thread.metadata?.[telegramStorefrontChatIdKey];
  const support = thread.variant === SUPPORT_THREAD_VARIANT;
  if (!support && typeof account !== "string") {
    return;
  }
  const task = await taskForDelivery(subject, input, thread.variant);
  if (task?.customerId !== input.customerId) {
    return;
  }
  if (support && !account) {
    const placements = await social.chatsToCrmModuleTasks.channels({
      chatId: input.chatId,
      taskId: task.id,
    });
    const primary = await social.thread.find(
      inIds(
        "id",
        placements.map(({ threadId }) => threadId),
      ),
    );
    const accounts = new Set(
      primary
        .map(({ metadata }) => metadata?.[telegramStorefrontChatIdKey])
        .filter(Boolean),
    );
    if (accounts.size !== 1) {
      return;
    }
    [account] = accounts;
  }
  if (
    typeof account === "string" &&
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
    const thread = destination.nativeTopic
      ? await social.thread.findById({ id: input.threadId })
      : undefined;
    const fileIds = customerWorkAttachments(input.message).map(({ id }) => id);
    if (input.documentId) {
      fileIds.unshift(input.documentId);
    }
    await notification.topic.queueConversationReply({
      messageId: input.message.id,
      destination: { provider: "telegram", account: destination.account },
      label: destination.nativeTopic ? undefined : destination.label,
      description: input.message.description,
      interaction: readCustomerWorkRatePrompt(input.message)
        ? undefined
        : (orderCheckoutTelegramInteraction(input.message) ??
          input.message.interaction),
      thread: thread ?? undefined,
      fileIds,
    });
  }
}
