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
      openStorefrontOrder,
      storefrontConversation: jest.fn(async () => orderView),
      view: jest.fn(async () => orderView),
    },
  };
  const service = new Service(subject as never);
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
    click,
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
    expect(f.select).toHaveBeenLastCalledWith(
      f.customerId,
      f.storeId,
      "web",
      f.orderTask.id,
    );
  },
);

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
