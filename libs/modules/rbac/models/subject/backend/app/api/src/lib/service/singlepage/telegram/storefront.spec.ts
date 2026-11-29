/// <reference types="jest" />

import { Service as Delivery } from "../ecommerce/customer-work/delivery";
import { Service } from "./storefront";

const recommendation = {
  id: "ca0617ff-b241-4203-b786-e84d6f378bd8",
  productId: "7f209afe-fac2-4463-900b-4ae31473298c",
};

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

it("passes the delivered Social message to the order command and queues its rate prompt", async () => {
  const { service, dependencies, conversation } = fixture();
  const view = { ...conversation, ratePromptMessageId: "rate-prompt" };
  const prompt = { id: view.ratePromptMessageId };
  const { notification, social } = dependencies.modules;
  notification.notification.findTelegramReplyDelivery.mockResolvedValue({
    id: recommendation.id,
    status: "sent",
    reciever: "23",
    sourceSystemId: "91",
  });
  social.message.findById.mockResolvedValue(prompt);
  social.threadsToMessages.find.mockResolvedValue([{ id: "placement" }]);
  dependencies.agentServices.execute.mockResolvedValue({ view });

  const queue = jest
    .spyOn(Delivery.prototype, "queue")
    .mockResolvedValue(undefined);
  try {
    await expect(
      service.orderRecommendation("customer", {
        productId: recommendation.productId,
        telegramMessageId: "91",
      }),
    ).resolves.toEqual({ view });

    expect(
      notification.notification.findTelegramReplyDelivery,
    ).toHaveBeenCalledWith({ recipient: "23", messageId: "91" });
    expect(dependencies.agentServices.execute).toHaveBeenCalledWith(
      "customer",
      {
        operation: "order-recommendation",
        messageId: recommendation.id,
        productId: recommendation.productId,
      },
      { channel: "telegram", telegramChatId: "23", storeSlug: "store-slug" },
    );
    expect(queue).toHaveBeenCalledWith({
      customerId: "customer",
      chatId: view.chatId,
      threadId: view.threadId,
      message: prompt,
    });
  } finally {
    queue.mockRestore();
  }
});

it.each([
  ["an unknown delivery", undefined],
  [
    "another recipient",
    { status: "sent", reciever: "24", sourceSystemId: "91" },
  ],
  [
    "an earlier chunk",
    { status: "sent", reciever: "23", sourceSystemId: "92" },
  ],
  [
    "an unsent delivery",
    { status: "pending", reciever: "23", sourceSystemId: "91" },
  ],
])(
  "rejects a recommendation callback from %s",
  async (_description, delivery) => {
    const { service, dependencies } = fixture();
    dependencies.modules.notification.notification.findTelegramReplyDelivery.mockResolvedValue(
      delivery,
    );

    await expect(
      service.orderRecommendation("customer", {
        productId: recommendation.productId,
        telegramMessageId: "91",
      }),
    ).rejects.toThrow("The delivered recommendation is unavailable");
    expect(dependencies.agentServices.execute).not.toHaveBeenCalled();
  },
);

it("queues the saved recommendation keyboard for the customer's bound private chat", async () => {
  const createDelivery = jest.fn().mockResolvedValue({ id: recommendation.id });
  const dependencies = {
    module: {
      identity: { find: async () => [{ id: "customer-telegram" }] },
      subjectsToIdentities: { find: async () => [{ id: "ownership" }] },
    },
    modules: {
      social: {
        chat: { findById: async () => ({ variant: "customer-work" }) },
        thread: {
          findById: async () => ({
            title: "Consultation",
            metadata: { telegramStorefrontChatId: "23" },
          }),
        },
        chatsToCrmModuleTasks: {
          forThread: async () => ({ crmModuleTaskId: "consultation-task" }),
        },
      },
      crm: {
        task: {
          findById: async () => ({
            id: "consultation-task",
            customerId: "customer",
          }),
        },
      },
      notification: {
        notification: { createDelivery },
        template: { find: async () => [{ id: "telegram-template" }] },
        topic: { find: async () => [{ id: "information-topic" }] },
        notificationsToTemplates: { findOrCreate: jest.fn() },
        topicsToNotifications: { findOrCreate: jest.fn() },
      },
    },
  };
  const interaction = {
    inline_keyboard: [
      [
        {
          text: "Order a business brief",
          callback_data: `svc:order:${recommendation.productId}`,
        },
      ],
    ],
  };

  await new Delivery(dependencies as never).queue({
    customerId: "customer",
    chatId: "consultation-chat",
    threadId: "consultation-thread",
    message: {
      id: recommendation.id,
      description: "You can order a business brief.",
      interaction,
    } as never,
  });

  expect(createDelivery).toHaveBeenCalledWith(
    expect.objectContaining({
      id: recommendation.id,
      reciever: "23",
      data: {
        socialModule: {
          message: {
            description: expect.stringContaining(
              "You can order a business brief.",
            ),
            interaction,
          },
          thread: undefined,
        },
      },
    }),
  );
});
