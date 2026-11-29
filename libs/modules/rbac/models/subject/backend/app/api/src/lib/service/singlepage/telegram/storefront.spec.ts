/// <reference types="jest" />

import { SUPPORT_THREAD_VARIANT } from "@sps/social/models/thread/sdk/model";
import {
  Service as Delivery,
  telegramCustomerWorkDestination,
} from "../ecommerce/customer-work/delivery";
import { Service } from "./storefront";

const operationKey = "9f5bd751-6022-4595-9a9c-17c176a6bdbe";
const recommendation = {
  id: "ca0617ff-b241-4203-b786-e84d6f378bd8",
  productId: "7f209afe-fac2-4463-900b-4ae31473298c",
};
const common = { language: "ru" as const, operationKey };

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
  const task = {
    id: conversation.taskId,
    customerId: "buyer",
    orderId: "order",
  };
  const thread = {
    id: conversation.threadId,
    variant: "default",
    metadata: { telegramStorefrontChatId: "23" },
  };
  const delivery = {
    id: recommendation.id,
    status: "sent",
    reciever: "23",
    sourceSystemId: "91",
    data: { telegramReplyMessageIds: ["90", "91"] },
  };
  const dependencies = {
    agentServices: {
      dialog: jest.fn(async (_, _turn, options) => {
        await options.verifyThread?.(conversation);
        await options.onSelect(conversation);
        return { conversation };
      }),
    },
    customerWork: {
      view: jest.fn().mockResolvedValue(conversation),
      orderSupport: {
        taskForThread: jest
          .fn()
          .mockResolvedValue({ task, chatId: conversation.chatId }),
        matchesCustomerSource: jest.fn().mockResolvedValue(false),
      },
    },
    module: {
      identity: { find: jest.fn().mockResolvedValue([{ id: "identity" }]) },
      subjectsToIdentities: {
        find: jest.fn().mockResolvedValue([{ id: "owner" }]),
      },
    },
    modules: {
      crm: { task: { findById: jest.fn().mockResolvedValue(task) } },
      notification: {
        notification: {
          findTelegramReplyDelivery: jest.fn().mockResolvedValue(delivery),
          findById: jest.fn(),
        },
        topic: { queueConversationReply: jest.fn() },
      },
      social: {
        chat: {
          findById: jest.fn().mockResolvedValue({ variant: "customer-work" }),
        },
        chatsToCrmModuleTasks: {
          channels: jest.fn(),
          forThread: jest.fn().mockResolvedValue({ crmModuleTaskId: task.id }),
        },
        message: { find: jest.fn().mockResolvedValue([]), findById: jest.fn() },
        thread: {
          find: jest.fn(),
          findById: jest.fn().mockResolvedValue(thread),
          update: jest.fn(),
        },
        threadsToMessages: {
          find: jest.fn().mockResolvedValue([{ id: "placement" }]),
        },
      },
    },
  };
  const service = new Service(dependencies as never, "store-slug", "23");
  return { service, dependencies, conversation, thread, delivery };
}

it("binds a selected support thread to the buyer before the shared response is published", async () => {
  const { service, dependencies, conversation, thread } = fixture();
  const update = dependencies.modules.social.thread.update;
  thread.variant = SUPPORT_THREAD_VARIANT;
  thread.metadata.telegramStorefrontChatId = "";
  dependencies.agentServices.dialog.mockImplementationOnce(
    async (_, _turn, options) => {
      await options.onSelect({ ...conversation, threadVariant: "support" });
      expect(update).toHaveBeenCalledWith({
        id: conversation.threadId,
        data: { metadata: { telegramStorefrontChatId: "23" } },
      });
      return { conversation };
    },
  );

  await service.turn("buyer", { ...common, kind: "start" }, []);
  expect(
    dependencies.customerWork.orderSupport.taskForThread,
  ).toHaveBeenCalledWith(conversation.threadId, conversation.chatId);
  expect(
    dependencies.modules.social.chatsToCrmModuleTasks.forThread,
  ).not.toHaveBeenCalled();
});

it.each(["sf:catalog", `svc:order:${recommendation.productId}`])(
  "passes the delivered Social message and unchanged keyboard value %s to the shared chat",
  async (value) => {
    const { service, dependencies, conversation } = fixture();
    await expect(
      service.turn(
        "buyer",
        {
          ...common,
          kind: "button",
          telegramMessageId: "91",
          value,
        },
        [],
      ),
    ).resolves.toEqual({ conversation });
    expect(dependencies.agentServices.dialog).toHaveBeenCalledWith(
      "buyer",
      { ...common, kind: "button", messageId: recommendation.id, value },
      expect.objectContaining({
        scope: "telegram",
        storeSlug: "store-slug",
        verifyThread: expect.any(Function),
      }),
    );
  },
);

it.each([
  undefined,
  { status: "sent", reciever: "24", sourceSystemId: "91" },
  { status: "sent", reciever: "23", sourceSystemId: "92" },
  { status: "pending", reciever: "23", sourceSystemId: "91" },
])("rejects an invalid button delivery: %j", async (delivery) => {
  const { service, dependencies } = fixture();
  dependencies.modules.notification.notification.findTelegramReplyDelivery.mockResolvedValue(
    delivery,
  );
  await expect(
    service.turn(
      "buyer",
      {
        ...common,
        kind: "button",
        telegramMessageId: "91",
        value: "sf:catalog",
      },
      [],
    ),
  ).rejects.toThrow("This Telegram button is unavailable");
  expect(dependencies.agentServices.dialog).not.toHaveBeenCalled();
});

it("rejects a delivered button after the original Telegram binding changes", async () => {
  const { service, thread } = fixture();
  thread.metadata.telegramStorefrontChatId = "24";
  await expect(
    service.turn(
      "buyer",
      {
        ...common,
        kind: "button",
        telegramMessageId: "91",
        value: "sf:catalog",
      },
      [],
    ),
  ).rejects.toThrow("This Telegram conversation is unavailable");
});

it("translates a reply to a secondary Telegram document into a Social quote", async () => {
  const { service, dependencies, conversation } = fixture();
  await service.turn(
    "buyer",
    {
      ...common,
      kind: "text",
      text: "Ответ",
      telegramMessageId: "92",
      replyToMessageId: "90",
    },
    [],
  );
  expect(
    dependencies.modules.notification.notification.findTelegramReplyDelivery,
  ).toHaveBeenCalledWith({
    recipient: "23",
    messageId: "90",
  });
  expect(
    dependencies.modules.social.threadsToMessages.find,
  ).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: expect.arrayContaining([
            expect.objectContaining({
              column: "threadId",
              value: conversation.threadId,
            }),
            expect.objectContaining({
              column: "messageId",
              value: recommendation.id,
            }),
          ]),
        },
      }),
    }),
  );
  expect(dependencies.agentServices.dialog.mock.calls[0][2]).toMatchObject({
    sourceSystemId: "telegram-storefront:23:92",
    replyToMessageId: recommendation.id,
  });
});

it("rejects a stale Telegram reply under the shared dialog thread check", async () => {
  const { service, dependencies } = fixture();
  dependencies.modules.social.threadsToMessages.find.mockResolvedValue([]);
  await expect(
    service.turn(
      "buyer",
      {
        ...common,
        kind: "text",
        text: "Ответ",
        telegramMessageId: "92",
        replyToMessageId: "90",
      },
      [],
    ),
  ).rejects.toThrow("Reply from the matching Telegram conversation");
});

it("allows a buyer to reply to their earlier support message", async () => {
  const { service, conversation, dependencies, thread } = fixture();
  thread.variant = SUPPORT_THREAD_VARIANT;
  const support = { ...conversation, threadVariant: "support" as const };
  dependencies.agentServices.dialog.mockImplementationOnce(
    async (_, _turn, options) => {
      await options.verifyThread(support);
      await options.onSelect(support);
      return { conversation: support };
    },
  );
  const matches = dependencies.customerWork.orderSupport.matchesCustomerSource;
  matches.mockResolvedValue(true);
  await expect(
    service.turn(
      "buyer",
      {
        ...common,
        kind: "text",
        text: "Уточнение",
        telegramMessageId: "93",
        replyToCustomerMessageId: "92",
      },
      [],
    ),
  ).resolves.toEqual({ conversation: support });
  expect(matches).toHaveBeenCalledWith(
    expect.objectContaining({
      customerId: "buyer",
      threadId: support.threadId,
      sourceSystemId: "telegram-storefront:23:92",
    }),
  );
});

it("queues an order prompt after the shared chat selects an order", async () => {
  const { service, dependencies, conversation } = fixture();
  const ratePromptMessageId = "rate-prompt";
  const prompt = { id: ratePromptMessageId };
  dependencies.modules.social.message.findById.mockResolvedValue(prompt);
  dependencies.customerWork.view.mockResolvedValue({
    ...conversation,
    ratePromptMessageId,
  });
  const queue = jest
    .spyOn(Delivery.prototype, "queue")
    .mockResolvedValue(undefined);
  try {
    await service.turn("buyer", { ...common, kind: "start" }, []);
    expect(queue).toHaveBeenCalledWith({
      customerId: "buyer",
      chatId: conversation.chatId,
      threadId: conversation.threadId,
      message: prompt,
    });
  } finally {
    queue.mockRestore();
  }
});

it("delivers a staff reply from the support thread to the bound buyer", async () => {
  const { dependencies, conversation, thread } = fixture();
  thread.variant = SUPPORT_THREAD_VARIANT;
  const interaction = {
    inline_keyboard: [[{ text: "Мои заказы", callback_data: "sf:orders" }]],
  };
  await new Delivery(dependencies as never).queue({
    customerId: "buyer",
    chatId: conversation.chatId,
    threadId: conversation.threadId,
    message: {
      id: recommendation.id,
      description: "Уже проверяем вопрос.",
      interaction,
    } as never,
  });
  expect(
    dependencies.modules.notification.topic.queueConversationReply,
  ).toHaveBeenCalledWith({
    messageId: recommendation.id,
    destination: { provider: "telegram", account: "23" },
    label: expect.stringContaining("Order"),
    description: "Уже проверяем вопрос.",
    interaction,
    thread: undefined,
    fileIds: [],
  });
});

it("delivers the first support reply to the buyer who opened the original order in Telegram", async () => {
  const { dependencies, conversation, thread } = fixture();
  thread.variant = SUPPORT_THREAD_VARIANT;
  thread.metadata.telegramStorefrontChatId = "";
  const social = dependencies.modules.social;
  social.chatsToCrmModuleTasks.channels.mockResolvedValue([
    { threadId: "primary" },
  ]);
  social.thread.find.mockResolvedValue([
    { metadata: { telegramStorefrontChatId: "23" } },
  ]);
  const scope = {
    customerId: "buyer",
    threadId: conversation.threadId,
    chatId: conversation.chatId,
  };
  await expect(
    telegramCustomerWorkDestination(dependencies as never, scope),
  ).resolves.toMatchObject({ account: "23" });
  expect(social.chatsToCrmModuleTasks.channels).toHaveBeenCalledWith({
    taskId: conversation.taskId,
    chatId: scope.chatId,
  });
  dependencies.module.subjectsToIdentities.find.mockResolvedValueOnce([]);
  await expect(
    telegramCustomerWorkDestination(dependencies as never, scope),
  ).resolves.toBeUndefined();
});
