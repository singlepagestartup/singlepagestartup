import { randomUUID } from "node:crypto";
import {
  customerWorkReplyFailureNoticeKey,
  storefrontConsultationPrefix,
  readStorefrontOrderButtons,
  storefrontOrderButtonsMetadataKey,
  storefrontOrderCallbackPrefix,
} from "@sps/rbac/models/subject/sdk/model";
import type { IFunnelStage } from "@sps/crm/models/funnel/sdk/model";
import { Service as CustomerDelivery } from "./delivery";
import { Service } from "./index";
import { storefrontOrderReference } from "./utils";

function fixture() {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    customerId: randomUUID(),
    assigneeId: randomUUID(),
    openingKey: storefrontConsultationPrefix,
    assigneeKind: "ai",
    revision: 3,
  };
  const stage: IFunnelStage = {
    id: "consult",
    name: "Consultation",
    instruction: "Help the buyer choose.",
    output: "chat",
    actions: [],
  };
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    eventId: randomUUID(),
    assignmentRevision: 1,
    executionId: randomUUID(),
  };
  const event = {
    id: input.eventId,
    taskId: task.id,
    revision: 2,
    kind: "customer-message",
    assignmentRevision: 1,
    detail: { assigneeId: task.assigneeId, messageId: randomUUID() },
  };
  const services = [
    { ru: "Бриф бизнеса", en: "Business brief", order: true },
    { ru: "Стратегия", en: "Strategy", order: true },
    { ru: "Фирменный стиль", en: "Brand identity", order: true },
    { ru: "Недоступная услуга", en: "Unavailable service", order: false },
  ].map(({ order, ...title }) => ({
    productId: randomUUID(),
    slug: title.en,
    title,
    order,
  }));
  const catalogForStore = jest.fn().mockResolvedValue({ products: services });
  const triggeringMessage = jest.fn().mockResolvedValue(null);
  const createWorkMessage = jest.fn(async (data) => ({
    ...data,
    id: randomUUID(),
    variant: "customer-work",
  }));
  const bindWorkReply = jest.fn();
  const findWorkMessage = jest.fn().mockResolvedValue([]);
  const completeWorkReply = jest.fn().mockResolvedValue(undefined);
  const linkOutput = jest.fn();
  const profileId = randomUUID();
  const markRead = jest.fn();
  const service = new Service({
    executionMessages: { link: linkOutput },
    storefront: { catalogForStore },
    modules: {
      ecommerce: {
        storesToProducts: { find: jest.fn().mockResolvedValue([]) },
      },
      crm: {
        task: {
          withWork: jest.fn(async (_, run) => run({ task, stage })),
        },
        tasksToStages: {
          findByIdEvent: jest.fn().mockResolvedValue(event),
          completeWorkReply,
        },
      },
      social: {
        message: {
          findById: triggeringMessage,
          createWorkMessage,
          bindWorkReply,
          find: findWorkMessage,
        },
        profilesToMessages: { create: jest.fn(), markRead },
        chatsToMessages: { create: jest.fn() },
        threadsToMessages: { append: jest.fn() },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  Object.assign(service, {
    replyChannel: jest.fn().mockResolvedValue({
      chatId: randomUUID(),
      threadId: randomUUID(),
    }),
    assignedAgentProfile: jest.fn().mockResolvedValue({ id: profileId }),
    storeWorker: jest.fn().mockResolvedValue(true),
  });
  const queue = jest.spyOn(CustomerDelivery.prototype, "queue");
  queue.mockResolvedValue(undefined);
  return {
    task,
    event,
    profileId,
    input,
    service,
    services,
    triggeringMessage,
    catalogForStore,
    linkOutput,
    bindWorkReply,
    findWorkMessage,
    completeWorkReply,
    markRead,
    queue,
  };
}

afterEach(() => jest.restoreAllMocks());

it("publishes two distinct order buttons from the current catalog", async () => {
  const {
    task,
    event,
    profileId,
    input,
    service,
    services,
    catalogForStore,
    linkOutput,
    bindWorkReply,
    completeWorkReply,
    markRead,
    queue,
  } = fixture();
  const [brief, strategy, brand, unavailable] = services;
  const text = "Для начала подойдут бриф бизнеса и стратегия.";
  const references = [
    unavailable.productId,
    randomUUID(),
    brief.productId,
    brief.productId.toUpperCase(),
    strategy.productId,
    brand.productId,
  ].map(storefrontOrderReference);

  await service.deliverReply({
    ...input,
    text: [text, ...references].join("\n"),
  });
  expect(catalogForStore).toHaveBeenCalledWith(task.storeId, task.customerId);
  const [{ message }] = queue.mock.calls[0];
  expect(linkOutput).toHaveBeenCalledWith({
    executionId: input.executionId,
    socialModuleMessageId: message.id,
    variant: "output",
  });
  expect(markRead).toHaveBeenCalledWith({
    profileId,
    messageId: event.detail.messageId,
  });
  expect(markRead.mock.invocationCallOrder[0]).toBeGreaterThan(
    queue.mock.invocationCallOrder[0],
  );
  expect(message.workReplyKey).toBe(`execution:${input.executionId}`);
  expect(bindWorkReply).toHaveBeenCalledWith(message.id, message.workReplyKey);
  expect(completeWorkReply).not.toHaveBeenCalled();
  expect(bindWorkReply.mock.invocationCallOrder[0]).toBeLessThan(
    linkOutput.mock.invocationCallOrder[0],
  );
  expect(message.description).toBe(text);
  expect(message.metadata?.[storefrontOrderButtonsMetadataKey]).toBe(true);
  expect(readStorefrontOrderButtons(message)).toEqual(
    [brief, strategy].map(({ productId, title }) => [
      {
        productId,
        text: `Заказать · ${title.ru}`,
        callback_data: `${storefrontOrderCallbackPrefix}${productId}`,
      },
    ]),
  );
});

it("keeps the offered configuration and label on a recommendation from an attached snapshot", async () => {
  const {
    task,
    input,
    service,
    services,
    triggeringMessage,
    catalogForStore,
    queue,
  } = fixture();
  const product = {
    ...services[0],
    storeId: task.storeId,
    offerId: randomUUID(),
    kind: "physical",
    type: "one_off",
    slug: "old-coffee",
    sku: "COF-BLUE",
    title: { en: "Original coffee" },
    configurationKey: "Blue",
  };
  triggeringMessage.mockResolvedValue({
    metadata: { attachedProduct: product },
  });
  await service.deliverReply({
    ...input,
    text: [
      "Order this configuration.",
      storefrontOrderReference(product.productId),
      storefrontOrderReference(services[1].productId),
    ].join("\n"),
  });
  const [{ message }] = queue.mock.calls[0];
  expect(catalogForStore).not.toHaveBeenCalled();
  expect(message.metadata?.storefrontOrderOffer).toEqual({
    storeId: task.storeId,
    productId: product.productId,
    offerId: product.offerId,
  });
  expect(
    readStorefrontOrderButtons(message)
      ?.flat()
      .map(({ text }) => text),
  ).toEqual(["Order · Original coffee"]);
});

it.each([
  ["execution", true],
  ["attempt", true],
  ["execution", false],
  ["attempt", false],
])(
  "reuses the %s reply with an execution ID present: %s",
  async (prefix, executed) => {
    const { input, service, findWorkMessage, bindWorkReply, queue } = fixture();
    const executionId = executed ? input.executionId : undefined;
    const reference = executionId ?? input.eventId;
    const expectedKey = `${prefix}:${reference}`;
    const messageId = randomUUID();
    findWorkMessage.mockImplementation(async ({ params }) => {
      const [filter] = params.filters.and;
      return filter.column === "workReplyKey" &&
        filter.method === "inArray" &&
        filter.value.includes(expectedKey)
        ? [{ id: messageId }]
        : [];
    });

    await expect(
      service.deliverReply({
        ...input,
        executionId,
        text: "Previously delivered",
      }),
    ).resolves.toEqual({ messageId, queuedWork: false });
    expect(bindWorkReply).not.toHaveBeenCalled();
    expect(queue).not.toHaveBeenCalled();
  },
);

it("keeps a blog response readable without resolving inline, fenced or truncated references", async () => {
  const { input, service, services, catalogForStore, queue } = fixture();
  const text = "Read [the article](https://singlepagestartup.com/en/blog).";
  const reference = storefrontOrderReference(services[0].productId);
  await service.deliverReply({
    ...input,
    text: `${text} \`${reference}\`\n\n\`\`\`\n${reference}\n\`\`\`\n[[storefront-ord`,
  });
  const [{ message }] = queue.mock.calls[0];
  expect(catalogForStore).not.toHaveBeenCalled();
  expect(message.description).toContain(text);
  expect(message.description).not.toContain("storefront-ord");
  expect(readStorefrontOrderButtons(message)).toBeUndefined();
});

it("publishes the reply without a keyboard when the recommended service is unavailable", async () => {
  const { input, service, services, queue } = fixture();
  const text = "You asked for this service.";
  await service.deliverReply({
    ...input,
    text: `${text}\n${storefrontOrderReference(services[3].productId)}`,
  });
  const [{ message }] = queue.mock.calls[0];
  expect(message.description).toBe(text);
  expect(readStorefrontOrderButtons(message)).toBeUndefined();
});

it("records a provider notice once without blocking later customer messages", async () => {
  const { input, service, findWorkMessage, bindWorkReply, queue, markRead } =
    fixture();
  const notice = {
    ...input,
    executionId: undefined,
    text: "Provider unavailable",
  };
  const result = await service.deliverReply(notice, true);
  const key = customerWorkReplyFailureNoticeKey(input.eventId);
  expect(bindWorkReply).toHaveBeenCalledWith(result.messageId, key);
  findWorkMessage.mockResolvedValueOnce([
    { id: result.messageId, workReplyKey: key },
  ]);
  await expect(service.deliverReply(notice, true)).resolves.toEqual(result);
  expect(queue).toHaveBeenCalledTimes(1);
  expect(markRead).not.toHaveBeenCalled();
});

it("keeps the input unread when delivery fails or the published message reports a failure", async () => {
  const { input, service, markRead, queue } = fixture();
  queue.mockRejectedValueOnce(new Error("delivery unavailable"));
  await expect(
    service.deliverReply({ ...input, text: "Answer" }),
  ).rejects.toThrow("delivery unavailable");
  await service.deliverReply({ ...input, text: "Provider unavailable" }, true);
  expect(markRead).not.toHaveBeenCalled();
});
