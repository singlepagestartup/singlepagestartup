import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import { Service } from "./delivery";

it("delivers an agent's saved failure message as text to the customer's linked Telegram thread", async () => {
  const telegramThread = {
    id: "thread",
    variant: "default",
    title: "Бриф бизнеса",
    metadata: { telegramStorefrontChatId: "27" },
  };
  const thread = jest.fn().mockResolvedValue(telegramThread);
  const queueConversationReply = jest.fn();
  const owner = jest.fn().mockResolvedValue([{ subjectId: "customer" }]);
  const delivery = new Service({
    module: {
      identity: { find: async () => [{ id: "identity" }] },
      subjectsToIdentities: { find: owner },
    },
    modules: {
      crm: {
        task: {
          findById: async () => ({
            id: "task",
            orderId: "order",
            customerId: "customer",
          }),
        },
      },
      social: {
        chat: { findById: async () => ({ variant: "customer-work" }) },
        thread: { findById: thread },
        chatsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: "task" }),
        },
      },
      notification: { topic: { queueConversationReply } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const message = {
    id: "message",
    variant: "customer-work",
    description:
      "Недостаточно USD для ответа. Пополните счёт и отправьте запрос ещё раз.",
    metadata: withSocialMessageSystemMetadata({
      source: "agent.work-reply-failure",
    }),
  } as Message;
  const input = {
    customerId: "customer",
    chatId: "chat",
    threadId: telegramThread.id,
    message,
  };
  await delivery.queue(input);
  expect(queueConversationReply).toHaveBeenCalledWith(
    expect.objectContaining({
      messageId: message.id,
      destination: { provider: "telegram", account: "27" },
      description: message.description,
      fileIds: [],
    }),
  );

  owner.mockResolvedValue([]);
  await delivery.queue(input);
  thread.mockResolvedValue({ ...telegramThread, metadata: {} });
  await delivery.queue(input);
  expect(queueConversationReply).toHaveBeenCalledTimes(1);
});
