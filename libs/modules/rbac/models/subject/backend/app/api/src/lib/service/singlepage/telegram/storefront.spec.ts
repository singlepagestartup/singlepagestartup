/// <reference types="jest" />

import { Service as Delivery } from "../ecommerce/customer-work/delivery";
import { Service } from "./storefront";

function fixture() {
  const conversation = {
    storeId: "store",
    taskId: "active-order",
    chatId: "chat",
    threadId: "active-thread",
    orderId: "order",
    status: "active",
    title: "Active order",
  };
  const dependencies = {
    agentServices: { selected: jest.fn(), execute: jest.fn() },
    customerWork: { messageFromStorefront: jest.fn() },
    modules: {
      notification: {
        notification: {
          findTelegramReplyDelivery: jest.fn(),
          findById: jest.fn(),
        },
      },
      social: {
        message: { find: jest.fn().mockResolvedValue([]), findById: jest.fn() },
        threadsToMessages: { find: jest.fn() },
      },
    },
  };
  dependencies.agentServices.selected.mockResolvedValue(conversation);
  const service = new Service(dependencies as never, "store-slug", "23");
  return { service, dependencies, conversation };
}

it("leaves a reply to an older order out of the active order", async () => {
  const { service, dependencies } = fixture();
  dependencies.modules.notification.notification.findTelegramReplyDelivery.mockResolvedValue(
    { id: "older-order-message" },
  );
  dependencies.modules.social.threadsToMessages.find.mockResolvedValue([]);

  const result = await service.message("customer", {
    text: "Измените срок",
    messageId: "72",
    replyToMessageId: "60",
    files: [],
  });

  expect(result).toEqual({ staleReply: true });
  expect(
    dependencies.customerWork.messageFromStorefront,
  ).not.toHaveBeenCalled();
});

it("accepts a reply to a secondary document from the active order", async () => {
  const { service, dependencies, conversation } = fixture();
  dependencies.modules.notification.notification.findTelegramReplyDelivery.mockResolvedValue(
    {
      id: "active-order-notification",
      sourceSystemId: "60",
      data: { telegramReplyMessageIds: ["58", "60"] },
    },
  );
  dependencies.modules.social.threadsToMessages.find.mockResolvedValue([
    { id: "placement" },
  ]);

  const result = await service.message("customer", {
    text: "Уточните срок",
    messageId: "72",
    replyToMessageId: "58",
    files: [],
  });

  expect(result).toEqual({ selected: conversation });
  expect(
    dependencies.modules.notification.notification.findTelegramReplyDelivery,
  ).toHaveBeenCalledWith({
    recipient: "23",
    messageId: "58",
  });
  expect(dependencies.customerWork.messageFromStorefront).toHaveBeenCalledWith(
    expect.objectContaining({
      taskId: conversation.taskId,
      telegramReplyToMessageId: "58",
    }),
  );
});

it("leaves a reply to the customer's own message in its original order", async () => {
  const { service, dependencies } = fixture();
  dependencies.modules.social.message.find
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ id: "older-order-input" }]);
  dependencies.modules.social.threadsToMessages.find.mockResolvedValue([]);

  const result = await service.message("customer", {
    text: "Ещё одно уточнение",
    messageId: "73",
    replyToCustomerMessageId: "57",
    files: [],
  });

  expect(result).toEqual({ staleReply: true });
  expect(
    dependencies.customerWork.messageFromStorefront,
  ).not.toHaveBeenCalled();
});

it("opens a general consultation for the first text and forwards the same Telegram message", async () => {
  const { service, dependencies, conversation } = fixture();
  const consultation = {
    ...conversation,
    taskId: "consultation",
    orderId: undefined,
  };
  dependencies.agentServices.selected
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(consultation);
  dependencies.agentServices.execute.mockResolvedValue({});

  await expect(
    service.message("customer", {
      text: "Какую услугу выбрать?",
      messageId: "72",
      files: [],
    }),
  ).resolves.toEqual({ selected: consultation });

  expect(dependencies.agentServices.execute).toHaveBeenCalledWith(
    "customer",
    { operation: "open-consultation", operationKey: expect.any(String) },
    { channel: "telegram", telegramChatId: "23", storeSlug: "store-slug" },
  );
  expect(dependencies.customerWork.messageFromStorefront).toHaveBeenCalledWith(
    expect.objectContaining({
      taskId: "consultation",
      sourceSystemId: "telegram-storefront:23:72",
      text: "Какую услугу выбрать?",
    }),
  );
});

it("ignores an already saved delivery before opening or looking up another task", async () => {
  const { service, dependencies } = fixture();
  dependencies.modules.social.message.find.mockResolvedValue([{ id: "saved" }]);

  await expect(
    service.message("customer", {
      text: "Измените срок",
      messageId: "72",
      files: [],
    }),
  ).resolves.toEqual({ duplicate: true });

  expect(dependencies.agentServices.selected).not.toHaveBeenCalled();
  expect(
    dependencies.customerWork.messageFromStorefront,
  ).not.toHaveBeenCalled();
});

it("queues the active rate prompt when the customer opens a previously selected web order", async () => {
  const { service, dependencies, conversation } = fixture();
  const prompt = { id: "rate-prompt" };
  const queue = jest
    .spyOn(Delivery.prototype, "queue")
    .mockResolvedValue(undefined);
  try {
    dependencies.agentServices.execute.mockResolvedValue({
      view: { ...conversation, ratePromptMessageId: prompt.id },
    });
    dependencies.modules.notification.notification.findById.mockResolvedValue(
      undefined,
    );
    dependencies.modules.social.message.findById.mockResolvedValue(prompt);
    dependencies.modules.social.threadsToMessages.find.mockResolvedValue([
      { id: "placement" },
    ]);

    await service.command("customer", {
      operation: "resume",
      taskId: conversation.taskId,
    });

    expect(queue).toHaveBeenCalledWith({
      customerId: "customer",
      chatId: conversation.chatId,
      threadId: conversation.threadId,
      message: prompt,
    });
  } finally {
    queue.mockRestore();
  }
});
