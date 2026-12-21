import { randomUUID } from "node:crypto";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import { Service } from "./index";
import { Service as CustomerDelivery } from "./delivery";

function fixture() {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    customerId: randomUUID(),
    stageId: randomUUID(),
    orderId: randomUUID(),
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    assignmentRevision: 2,
    status: "active",
  };
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const actionId = randomUUID();
  const event = {
    id: randomUUID(),
    pending: true,
    kind: "customer-message",
    taskId: task.id,
    stageId: task.stageId,
    assignmentRevision: task.assignmentRevision,
    detail: {
      messageId: randomUUID(),
      assigneeId: task.assigneeId,
      replyActionId: actionId,
    },
  };
  const profileId = randomUUID();
  const action = {
    variant: "ai-execution",
    payload: {
      version: 1,
      phase: "reply_generation",
      status: "running",
      runId: `reply:${event.id}`,
      startedAt: new Date().toISOString(),
      steps: [],
      triggerMessageId: event.detail.messageId,
      replySocialProfileId: profileId,
    },
  };
  const findAction = jest.fn().mockResolvedValue(action);
  const remove = jest.fn(async () => {
    findAction.mockResolvedValue(null);
  });
  const finish = async (
    _id: string,
    onFinish: (id: string) => Promise<void>,
    before: (row: typeof event) => Promise<boolean>,
  ) => {
    if (event.pending && (await before(event))) {
      event.pending = false;
      await onFinish(actionId);
    }
  };
  const message = {
    id: randomUUID(),
    description: "",
    metadata: {},
    workReplyKey: "",
  };
  const create = jest.fn(
    async (input: { description: string; metadata: object }) =>
      Object.assign(message, input),
  );
  const forKey = jest.fn(
    async (query: { params: { filters: { and: { value: string }[] } } }) =>
      query.params.filters.and[0].value === message.workReplyKey
        ? [message]
        : [],
  );
  const bind = jest.fn(async (_id: string, key: string) => {
    message.workReplyKey = key;
  });
  const membership = () => ({ find: jest.fn().mockResolvedValue([{}]) });
  const chatLink = jest.fn();
  const threadLink = jest.fn();
  const authorLink = jest.fn();
  const actionInThread = membership();
  const delivery = jest
    .spyOn(CustomerDelivery.prototype, "queue")
    .mockResolvedValue();
  const service = new Service({
    executionStages: { pendingStageEntries: async () => [] },
    modules: {
      ecommerce: { storesToCrmModuleFunnels: { taskScopes: async () => [] } },
      crm: {
        task: {
          findById: async () => task,
          get: async () => task,
          withTask: async (
            _input: unknown,
            run: (task: object) => Promise<unknown>,
          ) => run(task),
          getFunnel: async () => ({
            definition: { stages: [{ id: task.stageId, name: "Бриф" }] },
          }),
        },
        tasksToStages: {
          findByIdEvent: async () => event,
          finishPending: finish,
        },
      },
      billing: { currency: { findById: async () => ({ slug: "usd" }) } },
      social: {
        action: { findById: findAction, delete: remove },
        chatsToCrmModuleTasks: {
          channels: async () => [
            { ...channel, threadId: randomUUID() },
            channel,
          ],
        },
        chatsToActions: membership(),
        threadsToActions: actionInThread,
        profilesToActions: membership(),
        message: {
          findById: async () => ({
            id: event.detail.messageId,
            description: "https://example.com/foo.txt",
          }),
          find: forKey,
          createWorkMessage: create,
          bindWorkReply: bind,
        },
        chatsToMessages: { create: chatLink },
        threadsToMessages: { find: async () => [channel], append: threadLink },
        profilesToMessages: { create: authorLink },
      },
    },
  } as never);
  jest.spyOn(service, "workFunding").mockResolvedValue({
    payer: "customer",
    currencyId: "usd",
    workTariff: {
      currencyId: "usd",
      settlementCurrency: "usd",
      reserveUsd: "2",
      formula: "provider_usd * (1 + work_markup_percent / 100)",
      formulaVersion: "1",
      inputs: { work_markup_percent: "100" },
    },
  });
  const scope = {
    taskId: task.id,
    storeId: task.storeId,
    eventId: event.id,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    capability: "text" as const,
  };
  return {
    service,
    scope,
    channel,
    profileId,
    task,
    event,
    action,
    actionId,
    actionInThread,
    create,
    bind,
    remove,
    message,
    chatLink,
    threadLink,
    authorLink,
    delivery,
  };
}

afterEach(() => jest.restoreAllMocks());

it("keeps a live reservation on replay until its delivered work is proven and its continuation ends", async () => {
  const task = { id: randomUUID(), storeId: randomUUID() } as Parameters<
    Service["finishDeliveredMessage"]
  >[0];
  const messageId = randomUUID();
  const hasReadCompletedWork = jest.fn().mockResolvedValue(false);
  const hasOtherPendingWork = jest.fn().mockResolvedValue(true);
  const customerRequest = jest.fn().mockResolvedValue({ state: "held" });
  const finishCustomerRequest = jest.fn().mockResolvedValue(true);
  const service = new Service({
    executionStages: { repository: { hasReadCompletedWork } },
    workLedger: { customerRequest, finishCustomerRequest },
    modules: {
      crm: {
        task: {
          withTask: async (_: unknown, run: () => Promise<void>) => run(),
        },
        tasksToStages: { hasOtherPendingWork },
      },
      social: { action: { findById: async () => undefined } },
    },
  } as never);

  await service.finishDeliveredMessage(task, messageId);
  expect(hasReadCompletedWork).toHaveBeenCalledWith(task.id, messageId);
  expect(customerRequest).not.toHaveBeenCalled();

  hasReadCompletedWork.mockResolvedValue(true);
  await service.finishDeliveredMessage(task, messageId);
  expect(hasOtherPendingWork).toHaveBeenCalledWith(
    task.id,
    messageId,
    messageId,
  );
  expect(finishCustomerRequest).not.toHaveBeenCalled();

  hasOtherPendingWork.mockResolvedValue(false);
  await service.finishDeliveredMessage(task, messageId);
  expect(finishCustomerRequest).toHaveBeenCalledWith(task.storeId, messageId);
});

it.each([
  ["wallet-balance", "Не хватает USD"],
  ["wallet-unavailable", "нужен счёт в USD в банке магазина"],
] as const)(
  "records a reservation refusal in the triggering thread before acknowledging it (%s)",
  async (reason, summary) => {
    const f = fixture();
    await expect(
      f.service.failForCustomerWalletBalance(f.scope, reason),
    ).resolves.toBe(true);
    await expect(
      f.service.failForCustomerWalletBalance(f.scope, reason),
    ).resolves.toBe(true);
    await expect(f.service.prepareReply(f.scope)).resolves.toEqual({
      id: f.event.id,
      state: "failed",
    });
    const key = customerWorkReplyFailureNoticeKey(f.event.id);
    expect(f.message).toMatchObject({
      workReplyKey: key,
      metadata: {
        customerWorkReplyFailure: reason,
        systemMessage: {
          source: "rbac.work-reply-failure",
          excludeFromOpenRouter: true,
        },
      },
    });
    expect(f.message.description).toContain(summary);
    expect(f.message.description).toMatch(
      /https?:\/\/[^)]+\/ru\/rbac\/subjects\/wallets/,
    );
    const id = f.message.id;
    expect(f.chatLink).toHaveBeenCalledWith({
      data: { chatId: f.channel.chatId, messageId: id },
    });
    expect(f.threadLink).toHaveBeenCalledWith({
      data: { threadId: f.channel.threadId, messageId: id },
    });
    expect(f.authorLink).toHaveBeenCalledWith({
      data: { profileId: f.profileId, messageId: id },
    });
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(f.delivery).toHaveBeenCalledTimes(1);
    expect(f.delivery).toHaveBeenCalledWith(
      expect.objectContaining({
        ...f.channel,
        customerId: f.task.customerId,
        message: expect.objectContaining({
          id,
          description: f.message.description,
        }),
      }),
    );
    expect(f.remove.mock.invocationCallOrder[0]).toBeGreaterThan(
      f.delivery.mock.invocationCallOrder[0],
    );
  },
);

it.each([
  ["attachment", "вложение"],
  ["size", "размер изображения"],
  ["quality", "уровень качества"],
  ["aspect_ratio", "соотношение сторон"],
  ["prompt", "описание изображения"],
  ["prepare", "подготовить ответ"],
] as const)(
  "stores one %s failure after the reply reaches a terminal state",
  async (cause, text) => {
    const f = fixture();
    await f.service.ack({
      eventId: f.event.id,
      failed: true,
      replyFailure: cause,
    });
    await f.service.ack({ eventId: f.event.id, failed: true });
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(f.message.description).toContain(text);
    expect(f.delivery).toHaveBeenCalledTimes(1);
  },
);

it("publishes a terminal failure if the reply was paused for store funding", async () => {
  const f = fixture();
  f.action.payload.status = "awaiting-funds";

  await f.service.ack({ eventId: f.event.id, failed: true });

  expect(f.event.pending).toBe(false);
  expect(f.message.workReplyKey).toBe(
    customerWorkReplyFailureNoticeKey(f.event.id),
  );
  expect(f.create).toHaveBeenCalledTimes(1);
  expect(f.remove).toHaveBeenCalledTimes(1);
});

it("explains a rejected agent key once and does not ask the buyer to retry", async () => {
  const f = fixture();
  await f.service.ack({
    eventId: f.event.id,
    failed: true,
    replyFailure: "agent-key",
  });
  await f.service.ack({ eventId: f.event.id, failed: true });
  expect(f.message.description).toContain(
    "Владелец магазина должен проверить подключение агента",
  );
  expect(f.message.description).not.toContain("Отправьте сообщение ещё раз");
  expect(f.message.metadata).toMatchObject({
    customerWorkReplyFailure: "agent-key",
  });
  expect(f.create).toHaveBeenCalledTimes(1);
});

it("keeps the attachment and model identifiable in the language of the stage without publishing a local path", async () => {
  const f = fixture();
  await f.service.ack({
    eventId: f.event.id,
    failed: true,
    replyFailure: "attachment",
    rejectedFile: {
      name: "/private/drafts/source_notes.pdf",
      model: "text-provider/alpha",
    },
  });
  expect(f.message.description).toContain(
    "Модель `text-provider/alpha` не смогла прочитать файл `source_notes.pdf`",
  );
  expect(f.message.description).not.toContain("/private");
});

it("recognizes an earlier terminal action and returns the same message on replay", async () => {
  const f = fixture();
  f.event.pending = false;
  f.action.payload.status = "failed";
  Object.assign(f.action.payload, { replyFailure: "wallet-balance" });
  await expect(
    f.service.publishFailedReply(f.event.id, f.actionId),
  ).resolves.toBe(f.message.id);
  await expect(
    f.service.publishFailedReply(f.event.id, f.actionId),
  ).resolves.toBe(f.message.id);
  expect(f.create).toHaveBeenCalledTimes(1);
  expect(f.remove).toHaveBeenCalledTimes(1);
  expect(f.delivery).toHaveBeenCalledTimes(1);
});

it("preserves the action and propagates a queue failure to the pending-event transaction", async () => {
  const f = fixture();
  f.delivery.mockRejectedValueOnce(new Error("queue offline"));
  await expect(
    f.service.ack({ eventId: f.event.id, failed: true }),
  ).rejects.toThrow("queue offline");
  expect(f.remove).not.toHaveBeenCalled();
});

it("refuses a misplaced action and skips background stage checks", async () => {
  const f = fixture();
  f.actionInThread.find.mockResolvedValue([]);
  await expect(
    f.service.ack({ eventId: f.event.id, failed: true }),
  ).rejects.toThrow("matching conversation");
  f.event.pending = true;
  f.event.kind = "stage-check";
  await f.service.ack({ eventId: f.event.id, failed: true });
  expect(f.create).not.toHaveBeenCalled();
  expect(f.delivery).not.toHaveBeenCalled();
});
