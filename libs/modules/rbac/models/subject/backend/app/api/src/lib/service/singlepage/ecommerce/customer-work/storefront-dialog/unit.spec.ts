import { randomUUID } from "node:crypto";
import type {
  IStorefrontConversation,
  TStorefrontDialogTurn,
} from "@sps/rbac/models/subject/sdk/model";
import {
  storefrontConsultationPrefix,
  storefrontOrderButtonsMetadataKey,
} from "@sps/rbac/models/subject/sdk/model";
import type { IModel as Message } from "@sps/social/models/message/sdk/model";
import { Service, type IStorefrontDialogContext } from "./index";

interface IStored {
  id: string;
  description: string;
  variant: string;
  metadata: Record<string, unknown>;
  interaction?: Message["interaction"];
  sourceSystemId?: string;
  workReplyKey?: string;
  taskId: string;
}

type TPublish = Parameters<
  ConstructorParameters<
    typeof Service
  >[0]["customerWork"]["publishStorefrontDialogReply"]
>[0];
type TPost = Parameters<
  ConstructorParameters<
    typeof Service
  >[0]["customerWork"]["postStorefrontDialogInput"]
>[0];

function setup() {
  const customerId = randomUUID();
  const storeId = randomUUID();
  const consultation: IStorefrontConversation = {
    storeId,
    title: "Consultation",
    status: "active",
    taskId: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
  };
  const order: IStorefrontConversation = {
    storeId,
    title: "Business brief",
    status: "active",
    orderId: randomUUID(),
    taskId: randomUUID(),
    chatId: randomUUID(),
    threadId: randomUUID(),
  };
  let selected: IStorefrontConversation | undefined;
  const conversations = new Map([
    [consultation.taskId, consultation],
    [order.taskId, order],
  ]);
  const services = Array.from({ length: 6 }, (_, index) => ({
    productId: randomUUID(),
    offerId: randomUUID(),
    consultation: true,
    slug: `service-${index}`,
    title: { en: `Service ${index + 1}`, ru: `Услуга ${index + 1}` },
    description: { en: "A working brief.", ru: "Рабочий бриф." },
    pricingLabel: { en: "30 SPS", ru: "30 SPS" },
    order: true,
  }));
  const stored: IStored[] = [];
  const checkout = jest.fn().mockResolvedValue(undefined);
  const post = jest.fn(async (input: TPost) => {
    if (input.text === "Подтверждаю оплату") {
      input.afterCommit(checkout);
    }
    if (
      stored.some(
        ({ sourceSystemId }) => sourceSystemId === input.sourceSystemId,
      )
    ) {
      return;
    }
    stored.push({
      id: randomUUID(),
      taskId: input.conversation.taskId,
      variant: "customer-work",
      description: input.text,
      metadata: input.storefrontInputMetadata,
      sourceSystemId: input.sourceSystemId,
    });
  });
  const publish = jest.fn(async (input: TPublish) => {
    const { conversation, workReplyKey, turnDigest, text, interaction } = input;
    expect(selected).toBe(conversation);
    const message = {
      id: randomUUID(),
      taskId: conversation.taskId,
      variant: "customer-work",
      description: text,
      metadata: {
        storefrontDialog: true,
        productCardReference: input.productCardReference,
        storefrontDialogThreadId: conversation.threadId,
        storefrontDialogTurn: { taskId: conversation.taskId, turnDigest },
      },
      interaction,
      workReplyKey,
    };
    stored.push(message);
    return message;
  });
  const findMessage = (id: string) =>
    stored.find((message) => message.id === id);
  const findConversation = (id: string) => {
    const taskId = findMessage(id)?.taskId;
    if (taskId) {
      return conversations.get(taskId);
    }
    return undefined;
  };
  const subject = {
    storefront: {
      catalogForStore: jest.fn().mockResolvedValue({ products: services }),
    },
    customerWork: {
      productFromCard: jest.fn(
        async (_, id) => findMessage(id)?.metadata.productCardReference,
      ),
      publishStorefrontDialogReply: publish,
      postStorefrontDialogInput: post,
      recentStorefrontOrderMessages: jest
        .fn()
        .mockResolvedValue([
          { text: "Please share your business goals." },
          { text: "We need a brief for a new business." },
        ]),
    },
    modules: {
      ecommerce: {
        order: {
          findById: jest.fn().mockResolvedValue({ status: "new" }),
          work: {
            findByOrder: jest.fn().mockResolvedValue({ state: "in-progress" }),
          },
        },
      },
      crm: {
        task: {
          findById: jest.fn(async ({ id }) => ({
            id,
            storeId,
            customerId,
            openingKey:
              id === consultation.taskId
                ? storefrontConsultationPrefix
                : "order",
          })),
        },
      },
      social: {
        message: {
          find: jest.fn(async ({ params }) => {
            return stored.filter((message) =>
              params.filters.and.every(
                ({ column, value }: { column: string; value: string }) => {
                  if (column.startsWith("metadata->>")) {
                    return (
                      message.metadata[column.slice("metadata->>".length)] ===
                      value
                    );
                  }
                  return (
                    message[column as "workReplyKey" | "variant"] === value
                  );
                },
              ),
            );
          }),
          findById: jest.fn(async ({ id }) => findMessage(id)),
        },
        threadsToMessages: {
          find: jest.fn(async ({ params }) => [
            {
              threadId: findConversation(params.filters.and[0].value)?.threadId,
            },
          ]),
        },
        chatsToMessages: {
          find: jest.fn(async ({ params }) => [
            { chatId: findConversation(params.filters.and[0].value)?.chatId },
          ]),
        },
        threadsToCrmModuleTasks: {
          forThread: jest.fn(async (threadId) => {
            const conversation = [...conversations.values()].find(
              (item) => item.threadId === threadId,
            );
            return { crmModuleTaskId: conversation?.taskId };
          }),
        },
      },
    },
  };
  const ctx: IStorefrontDialogContext = {
    storeId,
    files: [],
    afterCommit: jest.fn(),
    current: jest.fn(async () => selected),
    select: jest.fn(async (conversation) => {
      selected = conversation;
    }),
    orders: jest.fn().mockResolvedValue([order]),
    openConsultation: jest.fn().mockResolvedValue(consultation),
    order: jest.fn(
      async (productId: string, _sourceTaskId: string, messageId: string) => {
        const message = findMessage(messageId);
        if (message) {
          message.metadata.storefrontOrderTasks = { [productId]: order.taskId };
        }
        return order;
      },
    ),
    resume: jest.fn(async (id) => {
      const conversation = conversations.get(id);
      if (!conversation) {
        throw new Error("Not Found error. Conversation unavailable");
      }
      return conversation;
    }),
  };
  const dialog = new Service(
    subject as unknown as ConstructorParameters<typeof Service>[0],
  );
  const turn = (input: TStorefrontDialogTurn) =>
    dialog.turn(customerId, input, ctx);
  const navigation = () =>
    [...stored]
      .reverse()
      .find((message) =>
        message.workReplyKey?.startsWith("storefront-dialog:"),
      )!;
  const click = (message: IStored, value: string) =>
    turn({
      kind: "button",
      operationKey: randomUUID(),
      language: "ru",
      messageId: message.id,
      value,
    });
  const say = (text: string, operationKey = randomUUID()) =>
    turn({ kind: "text", operationKey, language: "ru", text });
  return {
    ctx,
    consultation,
    order,
    services,
    stored,
    post,
    publish,
    turn,
    navigation,
    click,
    say,
    checkout,
  };
}

it.each([
  "/catalog",
  "Какие у вас есть товары?",
  "Покажите каталог товаров.",
  "What products do you offer?",
  "Какие у вас услуги?",
  "Какие услуги у вас есть?",
  "Пожалуйста, покажите каталог.",
])(
  "handles %s as catalog navigation without starting AI work",
  async (text) => {
    const f = setup();
    const onReply = jest.fn();
    f.ctx.onReply = onReply;
    const result = await f.say(text);
    const catalog = f.navigation();
    expect(result.conversation).toEqual(f.consultation);
    expect(catalog.description).toBe("Каталог");
    expect(catalog.interaction?.inline_keyboard[0][0].text).toBe("Услуга 1");
    expect(f.stored).toContainEqual(
      expect.objectContaining({
        description: text,
        taskId: f.consultation.taskId,
        metadata: expect.objectContaining({ storefrontDialogNavigation: true }),
      }),
    );
    expect(onReply).toHaveBeenCalledWith(f.consultation, catalog);
    expect(f.post).toHaveBeenCalledWith(
      expect.objectContaining({ navigation: true }),
    );
  },
);

it("opens an existing catalog message with a legacy service button", async () => {
  const f = setup();
  await f.say("/catalog");
  const message = f.navigation();
  const button = message.interaction!.inline_keyboard![0][0];
  const saved = `sf:service:${f.services[0].productId}`;
  Object.assign(button, { callback_data: saved });
  await f.click(message, saved);
  expect(f.navigation().description).toContain("Услуга 1");
});

it("paginates, publishes a current service card, and calls native order only for its saved button", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await f.say("Каталог");
  const catalog = f.navigation();
  await f.click(catalog, "sf:catalog:1");
  const second = f.navigation();
  const productId = f.services[5].productId;
  const serviceButton = second.interaction!.inline_keyboard![0][0];
  expect(serviceButton).toMatchObject({
    text: "Услуга 6",
    callback_data: `sf:product:${productId}`,
  });
  await expect(f.click(second, `sf:order:${productId}`)).rejects.toThrow(
    "This button is unavailable",
  );
  await f.click(second, serviceButton.callback_data!);
  const product = f.navigation();
  expect(product.description).toContain("30 SPS");
  expect(product).toMatchObject({
    taskId: f.consultation.taskId,
    metadata: {
      productCardReference: {
        storeId: f.consultation.storeId,
        productId,
        offerId: f.services[5].offerId,
      },
    },
  });
  const orderButton = product.interaction!.inline_keyboard![0][0];
  expect(orderButton.callback_data).toBe(`sf:order:${productId}`);
  expect(onReply).toHaveBeenLastCalledWith(f.consultation, product);
  expect(f.ctx.order).not.toHaveBeenCalled();
  await f.ctx.select(f.order);
  await expect(f.click(product, `sf:order:${productId}`)).rejects.toThrow(
    "different conversation",
  );
  expect(f.ctx.order).not.toHaveBeenCalled();
  await f.ctx.select(f.consultation);
  await expect(f.click(product, orderButton.callback_data!)).resolves.toEqual({
    conversation: f.order,
  });
  expect(product.metadata.storefrontOrderTasks).toEqual({
    [productId]: f.order.taskId,
  });
  await expect(f.click(product, orderButton.callback_data!)).resolves.toEqual({
    conversation: f.order,
  });
  expect(f.ctx.order).toHaveBeenLastCalledWith(
    productId,
    f.consultation.taskId,
    product.id,
  );
  const reply = f.navigation();
  expect(reply).toMatchObject({
    taskId: f.order.taskId,
    description: expect.stringContaining("Please share your business goals."),
  });
  expect(onReply).toHaveBeenLastCalledWith(f.order, reply);
  const orderRequests = jest.mocked(f.ctx.order).mock.calls.length;
  await f.ctx.select({ ...f.order, taskId: randomUUID() });
  await expect(f.click(product, `sf:order:${productId}`)).rejects.toThrow(
    "different conversation",
  );
  await expect(f.click(second, `sf:product:${productId}`)).rejects.toThrow(
    "different conversation",
  );
  expect(f.ctx.order).toHaveBeenCalledTimes(orderRequests);
  expect(f.navigation()).toBe(reply);
});

it("validates and opens a persisted consultant recommendation", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  const productId = f.services[0].productId;
  const value = `svc:order:${productId}`;
  const message = {
    id: randomUUID(),
    taskId: f.consultation.taskId,
    variant: "customer-work",
    description: "Это подходящая услуга.",
    metadata: { [storefrontOrderButtonsMetadataKey]: true },
    workReplyKey: `execution:${randomUUID()}`,
    interaction: {
      inline_keyboard: [
        [{ text: "Заказать · Услуга 1", callback_data: value }],
      ],
    },
  };
  f.stored.push(message);
  await f.ctx.select(f.consultation);
  await expect(f.click(message, value)).resolves.toEqual({
    conversation: f.order,
  });
  expect(message.metadata).toMatchObject({
    storefrontOrderTasks: { [productId]: f.order.taskId },
  });
  const reply = f.navigation();
  expect(reply).toMatchObject({
    taskId: f.order.taskId,
    description: expect.stringContaining("Please share your business goals."),
  });
  expect(onReply).toHaveBeenCalledWith(f.order, reply);
});

it("shows owned order status, opens its thread and records and deduplicates exit in the order history", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await f.say("Какие у меня есть заказы?");
  expect(f.navigation().interaction?.inline_keyboard[0][0].text).toContain(
    "В работе",
  );
  await expect(
    f.click(f.navigation(), `sf:status:${f.order.taskId}`),
  ).resolves.toEqual({ conversation: f.consultation });
  expect(f.navigation().description).toContain("В работе");
  expect(f.navigation().taskId).toBe(f.consultation.taskId);
  await expect(
    f.click(f.navigation(), `sf:resume:${f.order.taskId}`),
  ).resolves.toEqual({ conversation: f.order });
  expect(f.navigation().taskId).toBe(f.order.taskId);
  expect(f.navigation().description).toContain(
    "Please share your business goals.",
  );
  expect(f.navigation().description).toContain(
    "We need a brief for a new business.",
  );
  expect(onReply).toHaveBeenLastCalledWith(f.order, f.navigation());
  onReply.mockClear();
  const key = randomUUID();
  await expect(f.say("Выйти из заказа", key)).resolves.toEqual({
    conversation: f.consultation,
  });
  const reply = f.navigation();
  expect(reply.taskId).toBe(f.consultation.taskId);
  await expect(f.say("Выйти из заказа", key)).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.navigation()).toBe(reply);
  expect(onReply).toHaveBeenCalledTimes(1);
  expect(onReply).toHaveBeenCalledWith(f.consultation, reply);
  const exits = f.stored.filter(
    ({ description }) => description === "Выйти из заказа",
  );
  expect(exits).toEqual([
    expect.objectContaining({
      variant: "customer-work",
      taskId: f.order.taskId,
      metadata: expect.objectContaining({
        storefrontDialogNavigation: true,
        storefrontDialogTurn: expect.objectContaining({
          taskId: f.order.taskId,
          threadId: f.order.threadId,
          replyTaskId: f.consultation.taskId,
        }),
      }),
    }),
  ]);
  await expect(f.say("Каталог", key)).rejects.toThrow("request key belongs");
});

it("routes /status to the current order without posting a paid agent request", async () => {
  const f = setup();
  jest.mocked(f.ctx.orders).mockResolvedValue([
    {
      ...f.order,
      orderId: randomUUID(),
      taskId: randomUUID(),
      title: "Another order",
    },
    f.order,
  ]);
  await f.say("/orders");
  await f.click(f.navigation(), `sf:status:${f.order.taskId}`);
  await f.click(f.navigation(), `sf:resume:${f.order.taskId}`);
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await expect(f.say("/status")).resolves.toEqual({
    conversation: f.consultation,
  });
  const reply = f.navigation();
  expect(reply.description).toContain("В работе");
  expect(reply.description).toContain(
    `${f.order.orderId?.slice(0, 8)} · ${f.order.title}`,
  );
  expect(f.stored).toContainEqual(
    expect.objectContaining({
      variant: "customer-work",
      description: "/status",
      taskId: f.order.taskId,
      metadata: expect.objectContaining({
        storefrontDialogNavigation: true,
        storefrontDialogTurn: expect.objectContaining({
          taskId: f.order.taskId,
          threadId: f.order.threadId,
          replyTaskId: f.consultation.taskId,
        }),
      }),
    }),
  );
  expect(onReply).toHaveBeenCalledWith(f.consultation, reply);
  expect(f.post).toHaveBeenCalledWith(
    expect.objectContaining({
      text: "/status",
      navigation: true,
    }),
  );
});

it("keeps a completed order's text and attachment in its existing support thread", async () => {
  const f = setup();
  const support: IStorefrontConversation = {
    ...f.order,
    status: "closed",
    threadVariant: "support",
    threadId: randomUUID(),
  };
  await f.ctx.select(support);
  const file = new File(["brief"], "brief.txt");
  f.ctx.files = [file];
  f.ctx.replyToMessageId = randomUUID();
  await expect(f.say("Вот файл.")).resolves.toEqual({
    conversation: support,
  });
  expect(f.stored).toEqual([
    expect.objectContaining({
      variant: "customer-work",
      description: "Вот файл.",
      taskId: support.taskId,
      metadata: expect.objectContaining({
        storefrontDialogTurn: expect.objectContaining({
          taskId: support.taskId,
          threadId: support.threadId,
        }),
      }),
    }),
  ]);
  expect(f.post).toHaveBeenCalledWith(
    expect.objectContaining({
      conversation: support,
      attachments: [file],
      replyToMessageId: f.ctx.replyToMessageId,
    }),
  );
});

it("keeps specific advice in the consultant's normal work path and deduplicates after switching chats", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  const phrase = "Какие услуги есть для нового магазина?";
  const key = randomUUID();
  await expect(f.say(phrase, key)).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.stored).toEqual([
    expect.objectContaining({
      variant: "customer-work",
      description: phrase,
      taskId: f.consultation.taskId,
      metadata: expect.objectContaining({
        storefrontDialogTurn: expect.objectContaining({
          taskId: f.consultation.taskId,
          threadId: f.consultation.threadId,
        }),
      }),
    }),
  ]);
  const [message] = f.stored;
  expect(message.metadata.storefrontDialogNavigation).not.toBe(true);
  await f.ctx.select(f.order);
  await expect(f.say(phrase, key)).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.stored).toEqual([message]);
  expect(onReply).not.toHaveBeenCalled();
});

it("rejects replies in the wrong conversation before storing the message", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  f.ctx.verifyThread = jest.fn();
  await expect(f.say("Вот файл.")).rejects.toThrow("different conversation");
  expect(f.ctx.openConsultation).not.toHaveBeenCalled();
  expect(f.stored).toEqual([]);
  expect(onReply).not.toHaveBeenCalled();
});

it("recovers a missing navigation reply without duplicating the buyer request", async () => {
  const f = setup();
  const key = randomUUID();
  await f.say("Каталог", key);
  const [request] = f.stored;
  const reply = f.navigation();
  f.stored.splice(f.stored.indexOf(reply), 1);
  await f.ctx.select(f.order);
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await expect(f.say("Каталог", key)).resolves.toEqual({
    conversation: f.consultation,
  });
  const recovered = f.navigation();
  expect(recovered).toMatchObject({
    description: "Каталог",
    taskId: f.consultation.taskId,
    interaction: reply.interaction,
  });
  expect(f.stored).toEqual([
    expect.objectContaining({
      id: request.id,
      description: "Каталог",
      taskId: f.consultation.taskId,
    }),
    recovered,
  ]);
  expect(onReply.mock.calls).toEqual([[f.consultation, recovered]]);
});

it("uses a web thread's existing greeting on reopen and lets explicit starts send a fresh one", async () => {
  const f = setup();
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  f.ctx.quietReopen = true;
  const start = () =>
    f.turn({ kind: "start", operationKey: randomUUID(), language: "en" });
  await start();
  const greeting = f.navigation();
  expect(greeting).toMatchObject({
    taskId: f.consultation.taskId,
    description:
      "Hello! I can help you choose a product or service or find an order. What do you need?",
  });
  await expect(start()).resolves.toEqual({ conversation: f.consultation });
  expect(f.stored).toEqual([greeting]);
  expect(onReply.mock.calls).toEqual([[f.consultation, greeting]]);
  f.ctx.quietReopen = false;
  await start();
  const freshGreeting = f.navigation();
  expect(freshGreeting).toMatchObject({
    taskId: f.consultation.taskId,
    description: greeting.description,
    interaction: greeting.interaction,
  });
  expect(freshGreeting.id).not.toBe(greeting.id);
  expect(f.stored).toEqual([greeting, freshGreeting]);
  expect(onReply.mock.calls).toEqual([
    [f.consultation, greeting],
    [f.consultation, freshGreeting],
  ]);
});

it("retries a persisted payment after dispatch failure with one buyer message", async () => {
  const f = setup();
  await f.ctx.select(f.order);
  const operationKey = randomUUID();
  const effects: (() => Promise<void>)[] = [];
  f.ctx.afterCommit = (effect) => {
    effects.push(effect);
  };
  f.checkout.mockRejectedValueOnce(new Error("Provider unavailable"));
  await expect(f.say("Подтверждаю оплату", operationKey)).resolves.toEqual({
    conversation: f.order,
  });
  await expect(effects.shift()?.()).rejects.toThrow("Provider unavailable");
  expect(effects).toHaveLength(0);
  expect(f.stored).toEqual([
    expect.objectContaining({
      variant: "customer-work",
      description: "Подтверждаю оплату",
      taskId: f.order.taskId,
    }),
  ]);
  const [buyerMessage] = f.stored;
  await f.ctx.select(f.consultation);
  await expect(f.say("Подтверждаю оплату", operationKey)).resolves.toEqual({
    conversation: f.order,
  });
  await expect(effects.shift()?.()).resolves.toBeUndefined();
  expect(effects).toHaveLength(0);
  expect(f.stored).toEqual([buyerMessage]);
});

it("stores web navigation and sends only when the initiating channel supplies delivery", async () => {
  const f = setup();
  await expect(f.say("Каталог")).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.stored).toMatchObject([
    {
      description: "Каталог",
      taskId: f.consultation.taskId,
      metadata: { storefrontDialogNavigation: true },
    },
    {
      description: "Каталог",
      taskId: f.consultation.taskId,
      metadata: { storefrontDialog: true },
    },
  ]);
  const webMessages = [...f.stored];
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await expect(f.say("Мои заказы")).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.stored).toMatchObject([
    ...webMessages,
    {
      description: "Мои заказы",
      taskId: f.consultation.taskId,
      metadata: { storefrontDialogNavigation: true },
    },
    {
      description: "Мои заказы",
      taskId: f.consultation.taskId,
      metadata: { storefrontDialog: true },
    },
  ]);
  const orders = f.stored[3];
  expect(orders.interaction?.inline_keyboard[0][0]).toMatchObject({
    text: expect.stringContaining(f.order.orderId!.slice(0, 8)),
    callback_data: `sf:status:${f.order.taskId}`,
  });
  expect(onReply).toHaveBeenCalledTimes(1);
  expect(onReply).toHaveBeenCalledWith(f.consultation, orders);
});
