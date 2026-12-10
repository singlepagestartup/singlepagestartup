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
import { Service, type IStorefrontDialogContext } from "./storefront-dialog";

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
        chatsToCrmModuleTasks: {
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
    stored.findLast((message) =>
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
    await f.say(text);
    expect(f.navigation().description).toBe("Каталог");
    expect(f.navigation().interaction?.inline_keyboard[0][0].text).toBe(
      "Услуга 1",
    );
    expect(f.post).toHaveBeenCalledWith(
      expect.objectContaining({
        navigation: true,
        text,
        conversation: f.consultation,
      }),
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
  await f.say("Каталог");
  const catalog = f.navigation();
  await f.click(catalog, "sf:catalog:1");
  const second = f.navigation();
  expect(second.interaction?.inline_keyboard[0][0].text).toBe("Услуга 6");
  const productId = f.services[5].productId;
  await expect(f.click(second, `sf:order:${productId}`)).rejects.toThrow(
    "This button is unavailable",
  );
  await f.click(second, `sf:product:${productId}`);
  const product = f.navigation();
  expect(product.description).toContain("30 SPS");
  expect(f.ctx.order).not.toHaveBeenCalled();
  await f.ctx.select(f.order);
  await expect(f.click(product, `sf:order:${productId}`)).rejects.toThrow(
    "different conversation",
  );
  expect(f.ctx.order).not.toHaveBeenCalled();
  await f.ctx.select(f.consultation);
  await expect(f.click(product, `sf:order:${productId}`)).resolves.toEqual({
    conversation: f.order,
  });
  await expect(f.click(product, `sf:order:${productId}`)).resolves.toEqual({
    conversation: f.order,
  });
  expect(f.ctx.order).toHaveBeenCalledTimes(2);
  expect(f.ctx.order).toHaveBeenLastCalledWith(
    productId,
    f.consultation.taskId,
    product.id,
  );
  expect(f.navigation().description).toContain(
    "Please share your business goals.",
  );
  await f.ctx.select({ ...f.order, taskId: randomUUID() });
  await expect(f.click(product, `sf:order:${productId}`)).rejects.toThrow(
    "different conversation",
  );
  expect(f.ctx.order).toHaveBeenCalledTimes(2);
  await expect(f.click(second, `sf:product:${productId}`)).rejects.toThrow(
    "different conversation",
  );
});

it("validates and opens a persisted consultant recommendation", async () => {
  const f = setup();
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
  await f.click(message, value);
  expect(f.ctx.order).toHaveBeenCalledWith(
    productId,
    f.consultation.taskId,
    message.id,
  );
});

it("shows owned order status, opens its thread and records and deduplicates exit in the order history", async () => {
  const f = setup();
  await f.say("Какие у меня есть заказы?");
  expect(f.navigation().interaction?.inline_keyboard[0][0].text).toContain(
    "В работе",
  );
  await f.click(f.navigation(), `sf:status:${f.order.taskId}`);
  expect(f.navigation().description).toContain("В работе");
  expect(f.navigation().taskId).toBe(f.consultation.taskId);
  await f.click(f.navigation(), `sf:resume:${f.order.taskId}`);
  expect(f.navigation().taskId).toBe(f.order.taskId);
  expect(f.navigation().description).toContain(
    "Please share your business goals.",
  );
  expect(f.navigation().description).toContain(
    "We need a brief for a new business.",
  );
  const key = randomUUID();
  await f.say("Выйти из заказа", key);
  await f.say("Выйти из заказа", key);
  expect(f.navigation().taskId).toBe(f.consultation.taskId);
  const exits = f.post.mock.calls
    .map(([input]) => input)
    .filter(({ text }) => text === "Выйти из заказа");
  expect(exits).toEqual([
    expect.objectContaining({ conversation: f.order, navigation: true }),
  ]);
  await expect(f.say("Каталог", key)).rejects.toThrow("request key belongs");
});

it("routes /status to the current order without posting a paid agent request", async () => {
  const f = setup();
  await f.say("/orders");
  await f.click(f.navigation(), `sf:status:${f.order.taskId}`);
  await f.click(f.navigation(), `sf:resume:${f.order.taskId}`);
  await f.say("/status");
  expect(f.navigation().description).toContain("В работе");
  expect(f.post).toHaveBeenLastCalledWith(
    expect.objectContaining({
      text: "/status",
      navigation: true,
      conversation: f.order,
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
  await f.say("Вот файл.");
  expect(f.post).toHaveBeenCalledWith(
    expect.objectContaining({
      conversation: support,
      attachments: [file],
      replyToMessageId: f.ctx.replyToMessageId,
    }),
  );
  expect(f.publish).not.toHaveBeenCalled();
});

it("keeps specific advice in the consultant's normal work path and deduplicates after switching chats", async () => {
  const f = setup();
  const phrase = "Какие услуги есть для нового магазина?";
  const key = randomUUID();
  await f.say(phrase, key);
  await f.ctx.select(f.order);
  await expect(f.say(phrase, key)).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.publish).not.toHaveBeenCalled();
  expect(
    f.stored.filter(({ description }) => description === phrase),
  ).toHaveLength(1);
  expect(f.post).toHaveBeenCalledWith(
    expect.objectContaining({ text: phrase, conversation: f.consultation }),
  );
});

it("rejects replies in the wrong conversation before storing the message", async () => {
  const f = setup();
  f.ctx.verifyThread = jest.fn();
  await expect(f.say("Вот файл.")).rejects.toThrow("different conversation");
  expect(f.ctx.openConsultation).not.toHaveBeenCalled();
  expect(f.post).not.toHaveBeenCalled();
});

it("binds a Telegram reply to the quoted product card even after another card was opened", async () => {
  const f = setup();
  f.ctx.telegram = true;
  await f.say("/catalog");
  const list = f.navigation();
  await f.click(list, "sf:product:" + f.services[0].productId);
  const a = f.navigation();
  await f.click(list, "sf:product:" + f.services[1].productId);
  const b = f.navigation();
  expect(a.metadata.productCardReference).toEqual({
    storeId: f.ctx.storeId,
    productId: f.services[0].productId,
    offerId: f.services[0].offerId,
  });
  expect(b.metadata.productCardReference).toEqual({
    storeId: f.ctx.storeId,
    productId: f.services[1].productId,
    offerId: f.services[1].offerId,
  });
  const key = randomUUID();
  f.ctx.replyToMessageId = a.id;
  await f.say("Какие услуги есть?", key);
  expect(f.post).toHaveBeenLastCalledWith(
    expect.objectContaining({
      replyToMessageId: a.id,
      text: "Какие услуги есть?",
    }),
  );
  f.ctx.replyToMessageId = b.id;
  await expect(f.say("Какие услуги есть?", key)).rejects.toThrow(
    "Conflict error",
  );
});

it("recovers a missing navigation reply without duplicating the buyer request", async () => {
  const f = setup();
  const key = randomUUID();
  await f.say("Каталог", key);
  const reply = f.navigation();
  f.stored.splice(f.stored.indexOf(reply), 1);
  await f.ctx.select(f.order);
  await expect(f.say("Каталог", key)).resolves.toEqual({
    conversation: f.consultation,
  });
  expect(f.navigation().description).toBe("Каталог");
  expect(f.post).toHaveBeenCalledTimes(1);
});

it("uses a web thread's existing greeting on reopen and lets explicit starts send a fresh one", async () => {
  const f = setup();
  f.ctx.quietReopen = true;
  const start = () =>
    f.turn({ kind: "start", operationKey: randomUUID(), language: "en" });
  await start();
  await start();
  expect(f.publish).toHaveBeenCalledTimes(1);
  f.ctx.quietReopen = false;
  await start();
  expect(f.publish).toHaveBeenCalledTimes(2);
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
  await f.say("Подтверждаю оплату", operationKey);
  await expect(effects.shift()?.()).rejects.toThrow("Provider unavailable");
  await f.say("Подтверждаю оплату", operationKey);
  await expect(effects.shift()?.()).resolves.toBeUndefined();
  expect(f.checkout).toHaveBeenCalledTimes(2);
  expect(f.stored).toHaveLength(1);
});

it("stores web navigation and sends only when the initiating channel supplies delivery", async () => {
  const f = setup();
  await f.say("Каталог");
  expect(f.navigation().description).toBe("Каталог");
  const onReply = jest.fn();
  f.ctx.onReply = onReply;
  await f.say("Мои заказы");
  expect(onReply).toHaveBeenCalledTimes(1);
  expect(onReply).toHaveBeenCalledWith(f.consultation, f.navigation());
  expect(f.stored).toHaveLength(4);
});
