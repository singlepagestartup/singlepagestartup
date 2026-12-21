import { Service as TelegramStorefront } from "../../telegram/storefront";
import { Service as StorefrontDialog } from "./storefront-dialog";
import { ChatInput } from "../../social-module/chat/input";
import { randomUUID } from "node:crypto";
import { Service } from "./storefront";
import {
  storefrontConsultationPrefix,
  storefrontOrderButtonsMetadataKey,
  storefrontOrderCallbackPrefix,
} from "@sps/rbac/models/subject/sdk/model";

function recommendation(prefix = "execution") {
  const customerId = randomUUID();
  const storeId = randomUUID();
  const productId = randomUUID();
  const offerId = randomUUID();
  const source = {
    id: randomUUID(),
    customerId,
    storeId,
    orderId: null,
    status: "active",
    openingKey: storefrontConsultationPrefix + customerId,
  };
  const orderTask = {
    id: randomUUID(),
    customerId,
    storeId,
    productId,
    orderId: randomUUID(),
  };
  const orderView = { taskId: orderTask.id, orderId: orderTask.orderId };
  const message = {
    id: randomUUID(),
    variant: "customer-work",
    workReplyKey: `${prefix}:${randomUUID()}`,
    metadata: { [storefrontOrderButtonsMetadataKey]: true },
    interaction: {
      inline_keyboard: [
        [
          {
            text: "Order",
            callback_data: storefrontOrderCallbackPrefix + productId,
          },
        ],
      ],
    },
  };
  const channel = {
    threadId: randomUUID(),
    chatId: randomUUID(),
    crmModuleTaskId: source.id,
    openingKey: source.openingKey,
  };
  const openStorefrontOrder = jest.fn(async () => {
    source.status = "closed";
    return orderView;
  });
  const select = jest.fn();
  const subject = {
    isAuthorizedService: {
      canReadRecords: async (_id: string, paths: string[]) => new Set(paths),
    },
    findById: jest.fn(async () => ({ variant: "default" })),
    repository: {
      withSubjectLock: jest.fn(async (_scope, run) => run()),
      selectStorefrontConversation: select,
    },
    modules: {
      ecommerce: {
        store: { storefront: jest.fn(async () => ({ id: storeId })) },
      },
      social: {
        message: {
          findById: jest.fn(async () => message),
          updateWorkReplyActions: jest.fn(async (_id, _key, data) =>
            Object.assign(message, data),
          ),
        },
        threadsToMessages: {
          find: jest.fn(async () => [{ threadId: channel.threadId }]),
        },
        chatsToCrmModuleTasks: { forThread: jest.fn(async () => channel) },
      },
      crm: {
        task: {
          findById: jest.fn(async () => source),
          get: jest.fn(async () => orderTask),
        },
      },
    },
    ecommerceModuleOrderAssertAccess: jest.fn(),
    customerWork: {
      assertChatAccess: jest.fn(),
      openStorefrontOrder,
      storefrontConversation: jest.fn(async () => orderView),
      view: jest.fn(async () => orderView),
    },
  };
  const service = new Service(subject as never);
  const protectedActions = new Map<
    string,
    { id: string; payload: Record<string, unknown>; variant: string }
  >();
  const profileId = randomUUID();
  const links = () => {
    const rows: Record<string, string>[] = [];
    return {
      create: jest.fn(async ({ data }: { data: Record<string, string> }) => {
        rows.push({ ...data, variant: "default" });
      }),
      find: jest.fn(
        async ({
          params,
        }: {
          params: { filters: { and: { column: string; value: string }[] } };
        }) =>
          rows.filter((row) =>
            params.filters.and.every(
              (filter) => row[filter.column] === filter.value,
            ),
          ),
      ),
    };
  };
  Object.assign(subject.modules.social, {
    action: {
      findById: jest.fn(async ({ id }: { id: string }) =>
        protectedActions.get(id),
      ),
      recordChatButton: jest.fn(
        async (id: string, payload: Record<string, unknown>) =>
          protectedActions.set(id, { id, payload, variant: "chat-button" }),
      ),
    },
    chatsToActions: links(),
    threadsToActions: links(),
    profilesToActions: links(),
    chatsToMessages: {
      find: () => [{ chatId: channel.chatId, variant: "default" }],
    },
    chatsToThreads: { find: () => [{ ...channel, variant: "default" }] },
    chat: {
      findById: () => ({ id: channel.chatId, variant: "customer-work" }),
    },
    thread: { findById: () => ({ id: channel.threadId, variant: "default" }) },
    profile: { find: () => [{ id: profileId, variant: "default" }] },
    profilesToChats: { find: () => [{ profileId, variant: "default" }] },
  });
  const chatInput = new ChatInput(subject as never);
  const handleChatInput = jest.fn(
    (id: string, input: { kind: string; id: string }) =>
      chatInput.handleAction(id, input.id),
  );
  Object.assign(subject, {
    chatInput,
    handleChatInput,
    storefront: service,
    module: {
      subjectsToSocialModuleProfiles: {
        find: () => [{ socialModuleProfileId: profileId, variant: "default" }],
      },
    },
  });
  Object.assign(subject.customerWork, { taskForThread: () => source });
  const catalog = jest.fn();
  Object.assign(service, { products: catalog });
  catalog.mockResolvedValue([{ productId, offerId, order: true }]);
  const click = (id = productId) =>
    service.execute(
      customerId,
      {
        operation: "order-recommendation",
        messageId: message.id,
        productId: id,
      },
      { channel: "web" },
    );
  return {
    subject,
    click,
    protectedActions,
    handleChatInput,
    chatInput,
    profileId,
    message,
    storeId,
    customerId,
    source,
    productId,
    offerId,
    orderTask,
    orderView,
    openStorefrontOrder,
    catalog,
    select,
  };
}

it.each(["execution", "attempt"])(
  "resumes the same order on repeated checkout from a %s reply",
  async (prefix) => {
    const f = recommendation(prefix);
    await expect(f.click()).resolves.toEqual({ view: f.orderView });
    expect(f.openStorefrontOrder).toHaveBeenCalledWith(
      f.customerId,
      expect.objectContaining({
        productId: f.productId,
        offerId: f.offerId,
        consultationTaskId: f.source.id,
        selection: { quantity: 1 },
      }),
    );
    f.catalog.mockResolvedValue([]);
    await expect(f.click()).resolves.toEqual({ view: f.orderView });
    expect(f.openStorefrontOrder).toHaveBeenCalledTimes(1);
    expect(f.protectedActions.size).toBe(1);
    expect(f.handleChatInput).toHaveBeenCalledWith(f.customerId, {
      kind: "action",
      id: [...f.protectedActions.keys()][0],
    });
    expect(f.select).toHaveBeenLastCalledWith(
      f.customerId,
      f.storeId,
      "web",
      f.orderTask.id,
    );
  },
);

it("rejects foreign action replay and ignores unrelated Social action types", async () => {
  const f = recommendation();
  await f.click();
  const [id] = f.protectedActions.keys();
  await expect(f.chatInput.handleAction(randomUUID(), id)).rejects.toThrow(
    "unavailable",
  );
  const action = f.protectedActions.get(id)!;
  action.variant = "typing";
  await expect(f.chatInput.handleAction(f.customerId, id)).resolves.toEqual({});
  expect(f.openStorefrontOrder).toHaveBeenCalledTimes(1);
});

it("cannot select a button from a thread the buyer cannot read", async () => {
  const f = recommendation();
  f.subject.customerWork.assertChatAccess.mockRejectedValue(
    new Error("Private thread"),
  );
  await expect(f.click()).rejects.toThrow("Private thread");
  expect(f.protectedActions.size).toBe(0);
  expect(f.openStorefrontOrder).not.toHaveBeenCalled();
});

it("accepts a Telegram button only from its delivered message and handles its persisted Social action", async () => {
  const f = recommendation();
  const delivery = {
    id: f.message.id,
    reciever: "91",
    status: "sent",
    sourceSystemId: "10",
  };
  Object.assign(f.subject.modules, {
    notification: {
      notification: {
        findTelegramReplyDelivery: () => delivery,
        findById: () => delivery,
      },
    },
  });
  const subject = f.subject as unknown as ConstructorParameters<
    typeof TelegramStorefront
  >[0];
  Object.assign(subject.module, {
    identity: { find: () => [{ id: "identity" }] },
    subjectsToIdentities: { find: () => [{ subjectId: f.customerId }] },
  });
  Object.assign(f.subject.modules.social, {
    thread: {
      findById: () => ({
        variant: "default",
        metadata: { telegramStorefrontChatId: "91" },
      }),
    },
  });
  const handle = jest
    .spyOn(StorefrontDialog.prototype, "turn")
    .mockResolvedValue({ conversation: { taskId: f.orderTask.id } } as never);
  try {
    const turn = {
      kind: "button" as const,
      language: "en" as const,
      operationKey: randomUUID(),
      value: "svc:order:" + f.productId,
      telegramMessageId: "10",
    };
    const native = new TelegramStorefront(subject, "91");
    await expect(
      new TelegramStorefront(subject, "92").turn(f.customerId, turn, []),
    ).rejects.toThrow("unavailable");
    await expect(
      native.turn(f.customerId, { ...turn, telegramMessageId: "99" }, []),
    ).rejects.toThrow("unavailable");
    expect(f.protectedActions.size).toBe(0);
    await native.turn(f.customerId, turn, []);
    await native.turn(f.customerId, turn, []);
    const [action] = f.protectedActions.values();
    expect(f.protectedActions.size).toBe(1);
    expect(f.handleChatInput).toHaveBeenCalledWith(f.customerId, {
      kind: "action",
      id: action.id,
    });
    expect(action.payload).toMatchObject({
      label: "Order",
      input: {
        channel: "telegram",
        messageId: f.message.id,
        value: turn.value,
      },
    });
    expect(handle).toHaveBeenCalledWith(
      f.customerId,
      expect.objectContaining({ messageId: f.message.id, value: turn.value }),
      expect.objectContaining({ telegram: true }),
    );
  } finally {
    handle.mockRestore();
  }
});

it("revalidates the specific recommended configuration even when another offer becomes the default", async () => {
  const f = recommendation();
  const alternativeId = randomUUID();
  Object.assign(f.message.metadata, {
    storefrontOrderOffer: {
      storeId: f.storeId,
      productId: f.productId,
      offerId: alternativeId,
    },
  });
  f.catalog.mockImplementation(
    async (_storeId, _productId, _pricing, exactOfferId) =>
      exactOfferId === alternativeId
        ? []
        : [{ productId: f.productId, offerId: f.offerId, order: true }],
  );
  await expect(f.click()).rejects.toThrow("cannot be ordered");
  expect(f.catalog).toHaveBeenCalledWith(
    f.storeId,
    f.productId,
    false,
    alternativeId,
    f.customerId,
  );
  expect(f.openStorefrontOrder).not.toHaveBeenCalled();
});

it("captures only public product and offer facts for the buyer's message", async () => {
  const ref = {
    storeId: randomUUID(),
    productId: randomUUID(),
    offerId: randomUUID(),
  };
  const product = {
    id: ref.productId,
    title: { en: "Tea", internal: "secret" },
    slug: "tea",
    type: "one_off",
    kind: "physical",
    shortDescription: { en: "Loose leaf" },
    description: {
      en: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Darjeeling" }],
          },
        ],
      }),
    },
    adminTitle: "secret",
    metadata: { secret: true },
  };
  const offer = {
    id: ref.offerId,
    sku: "T-100",
    configurationKey: "100 g",
    settings: { secret: true },
  };
  const retailProducts = jest.fn().mockResolvedValue([{ product, offer }]);
  const featureValues = jest.fn().mockResolvedValue([
    { id: "fabric", string: { en: "Cotton" } },
    { id: "period", string: { en: "Monthly" } },
  ]);
  const subject = {
    isAuthorizedService: {
      canReadRecords: async (_id: string, paths: string[]) => new Set(paths),
    },
    modules: {
      ecommerce: {
        productsToAttributes: {
          find: async () => [
            { attributeId: "fabric" },
            { attributeId: "period" },
            { attributeId: "formula" },
            { attributeId: "private-value" },
          ],
        },
        attribute: { find: featureValues },
        attributeKeysToAttributes: {
          find: async () => [
            { attributeId: "fabric", attributeKeyId: "material" },
            { attributeId: "period", attributeKeyId: "interval" },
            { attributeId: "formula", attributeKeyId: "formula-key" },
            { attributeId: "private-value", attributeKeyId: "secret-key" },
          ],
        },
        attributeKey: {
          find: async () => [
            {
              id: "material",
              slug: "material",
              title: { en: "Material" },
              field: "string",
              type: "feature",
            },
            {
              id: "interval",
              slug: "interval",
              title: { en: "Billing period" },
              type: "interval",
              field: "string",
            },
            {
              id: "formula-key",
              slug: "price_formula",
              title: { en: "Formula" },
              field: "formula",
              type: "feature",
            },
            {
              id: "secret-key",
              slug: "warehouse-api_key",
              title: { en: "Warehouse" },
              field: "string",
              type: "feature",
            },
          ],
        },
        store: {
          findById: jest
            .fn()
            .mockResolvedValue({ id: ref.storeId, variant: "default" }),
          retailProducts,
        },
        storesToProducts: {
          quoteCurrencies: jest.fn().mockResolvedValue([
            {
              quote: { amount: "12", issues: [] },
              currency: { slug: "usd", symbol: "USD", title: "Dollar" },
            },
          ]),
        },
      },
    },
    customerWork: {
      availability: jest.fn().mockResolvedValue({ order: true }),
    },
  };
  const service = new Service(subject as never);
  const snapshot = await service.snapshotForAttachment(ref);
  expect(retailProducts).toHaveBeenCalledWith(
    ref.storeId,
    ref.productId,
    ref.offerId,
  );
  expect(featureValues.mock.calls[0][0].params.filters.and).toContainEqual({
    column: "id",
    method: "inArray",
    value: ["fabric", "period"],
  });
  expect(snapshot).toEqual({
    ...ref,
    attributes: [
      { title: { en: "Material" }, value: { en: "Cotton" } },
      { title: { en: "Billing period" }, value: { en: "Monthly" } },
    ],
    title: { en: "Tea" },
    shortDescription: { en: "Loose leaf" },
    description: { en: "Darjeeling" },
    configurationKey: "100 g",
    sku: "T-100",
    slug: "tea",
    kind: "physical",
    type: "one_off",
    order: true,
    pricingLabel: { ru: "12 USD", en: "12 USD" },
  });
  product.title.en = "Renamed";
  offer.configurationKey = "250 g";
  expect(snapshot?.title.en).toBe("Tea");
  expect(snapshot?.configurationKey).toBe("100 g");
  product.title.en = "";
  expect((await service.snapshotForAttachment(ref))?.title).toEqual({
    en: "tea",
  });
  retailProducts.mockResolvedValue([]);
  await expect(service.snapshotForAttachment(ref)).resolves.toBeUndefined();
});

it("checks the buyer, displayed action, open source and current catalog before creating an order", async () => {
  const f = recommendation();
  f.source.customerId = randomUUID();
  await expect(f.click()).rejects.toThrow("unavailable");
  f.source.customerId = f.customerId;
  await expect(f.click(randomUUID())).rejects.toThrow("unavailable");
  f.source.status = "closed";
  await expect(f.click()).rejects.toThrow("ended");
  f.source.status = "active";
  f.catalog.mockResolvedValue([{ productId: f.productId, order: false }]);
  await expect(f.click()).rejects.toThrow("cannot be ordered");
  expect(f.openStorefrontOrder).not.toHaveBeenCalled();
  expect(f.select).not.toHaveBeenCalled();
});

it("rejects a thread from another store on an explicitly scoped route", async () => {
  const customerId = randomUUID();
  const threadId = randomUUID();
  const storeId = randomUUID();
  const subject = {
    isAuthorizedService: {
      canReadRecords: async (_id: string, paths: string[]) => new Set(paths),
    },
    customerWork: {
      taskForThread: jest.fn(async () => ({ id: randomUUID(), storeId })),
    },
    modules: {
      ecommerce: {
        store: {
          findById: jest.fn(async () => ({ id: storeId, variant: "default" })),
        },
      },
    },
  };
  const service = new Service(subject as never);
  await expect(
    service.execute(
      customerId,
      {
        operation: "dialog",
        fromThread: true,
        turn: {
          kind: "text",
          language: "ru",
          text: "/catalog",
          threadId,
          operationKey: randomUUID(),
        },
      },
      { channel: "web", storeId: randomUUID() },
    ),
  ).rejects.toThrow("Conversation unavailable in this store");
});
