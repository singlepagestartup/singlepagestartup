import { randomUUID } from "node:crypto";
import { customerWorkRatePromptKey } from "@sps/rbac/models/subject/sdk/model";
import { Service } from ".";
import { customerWorkRateNotice } from "./utils";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import type { ITaskWorkflow as ITask } from "@sps/rbac/models/subject/sdk/model/src/lib/crm-task";
import type { IOrderPaymentConversation } from "@sps/ecommerce/models/order/sdk/model";
import type { ITaskHistoryEvent as ITaskEvent } from "@sps/ecommerce/relations/orders-to-crm-module-tasks-to-stages/sdk/model/src/lib/workflow";
import type { TCustomerWorkCommand } from "@sps/rbac/models/subject/sdk/model";

function fixture() {
  const taskId = randomUUID();
  const messageId = randomUUID();
  const priceKey = "c".repeat(64);
  const chatId = randomUUID();
  const threadId = randomUUID();
  const customerId = randomUUID();
  const storeId = randomUUID();
  const message = {
    id: messageId,
    variant: "customer-work",
    workReplyKey: customerWorkRatePromptKey(taskId, 2, priceKey),
    metadata: { customerWorkRatePrompt: { taskId, priceKey } },
  };
  const authenticationMe = jest.fn().mockResolvedValue({ authenticated: true });
  const channels = jest.fn().mockResolvedValue([{ chatId, threadId }]);
  const getFunnel = jest.fn().mockResolvedValue({ definition: { stages: [] } });
  const service = new Service({
    authenticationMe,
    modules: {
      billing: { paymentIntent: { isProviderAllowed: () => true } },
      crm: { task: { getFunnel } },
      social: { threadsToCrmModuleTasks: { channels } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  return {
    service,
    authenticationMe,
    channels,
    getFunnel,
    customerId,
    message,
    taskId,
    priceKey,
    storeId,
    channel: { chatId, threadId },
  };
}

function chatDecisionFixture() {
  const f = fixture();
  const internals = f.service as unknown as {
    chatDecision: (input: {
      text: string;
      task: object;
      channel: object;
      funding: object;
      replyToMessageId?: string | null;
      checkoutState?: IOrderPaymentConversation;
      mayDispatchCheckout: boolean;
      hasAttachments?: boolean;
    }) => Promise<unknown>;
    assignedAgentProfile: () => Promise<{ id: string }>;
    messagePage: (
      threadId: string,
      page: { limit: number; offset: number },
    ) => Promise<{ entries: object[]; hasNextPage: boolean }>;
  };
  jest
    .spyOn(internals, "assignedAgentProfile")
    .mockResolvedValue({ id: "agent" });
  const rate = {
    profileId: "agent",
    message: {
      ...f.message,
      description: "Подтвердите тариф. Расскажите о задаче.",
    },
  };
  const status = {
    profileId: "agent",
    message: {
      id: randomUUID(),
      description: "Статус заказа",
      interaction: {},
      metadata: withSocialMessageSystemMetadata({ source: "order-status" }),
    },
  };
  const messagePage = jest
    .spyOn(internals, "messagePage")
    .mockResolvedValue({ entries: [rate, status], hasNextPage: false });
  const classify = (
    text: string,
    replyToMessageId?: string | null,
    checkoutState?: IOrderPaymentConversation,
    hasAttachments?: boolean,
  ) =>
    internals.chatDecision({
      task: {
        id: f.taskId,
        customerId: f.customerId,
        storeId: f.storeId,
        status: "active",
        assigneeKind: "ai",
        assigneeId: "agent",
        assignmentRevision: 2,
      },
      channel: f.channel,
      funding: { payer: "customer" },
      text,
      replyToMessageId,
      checkoutState,
      mayDispatchCheckout: true,
      hasAttachments,
    });
  return {
    ...f,
    classify,
    messagePage,
    rate,
    status,
    internals,
  };
}

function checkoutReply(
  step: IOrderPaymentConversation["step"],
  buttons: { text: string; callback_data: string }[],
) {
  const f = chatDecisionFixture();
  const promptId = randomUUID();
  const prompt = {
    id: promptId,
    variant: "customer-work",
    description: "Выберите действие для оплаты заказа.",
    workReplyKey: `order-checkout:${promptId}`,
    interaction: { inline_keyboard: buttons.map((button) => [button]) },
  };
  f.messagePage.mockResolvedValue({
    entries: [{ profileId: "agent", message: prompt }],
    hasNextPage: false,
  });
  const state = { step, promptId, fileId: randomUUID() };
  return {
    ...f,
    prompt,
    answer: (text: string) => f.classify(text, undefined, state),
  };
}

it("selects a named method from the saved checkout prompt", async () => {
  const f = checkoutReply("method", [
    { text: "Stripe", callback_data: "method:stripe" },
    { text: "PayKeeper", callback_data: "method:paykeeper" },
  ]);
  await expect(f.answer("Оплачу через PayKeeper")).resolves.toEqual({
    operation: "chat-checkout",
    input: {
      kind: "button",
      messageId: f.prompt.id,
      value: "method:paykeeper",
    },
  });
});

it.each([
  "I already paid, what is the status?",
  "Я уже оплатил заказ",
  "Прошёл ли платёж?",
])(
  "keeps a payment status message in the order conversation (%s)",
  async (text) => {
    const f = checkoutReply("ready", [
      { text: "Перейти к оплате", callback_data: "pay" },
    ]);
    await expect(f.answer(text)).resolves.toBeUndefined();
  },
);

it("routes explicit skip and leaves an ordinary order comment as text", async () => {
  const f = checkoutReply("comment", [
    { text: "Без комментария", callback_data: "skip" },
  ]);
  await expect(f.answer("Давайте без комментария")).resolves.toMatchObject({
    input: { value: "skip" },
  });
  await expect(f.answer("Пришлите документы в PDF")).resolves.toBeUndefined();
});

it("requires the current payment button and explicit consent before dispatch", async () => {
  const f = checkoutReply("ready", [
    { text: "Перейти к оплате", callback_data: "pay" },
  ]);
  await expect(f.answer("А можно оплатить позже?")).resolves.toMatchObject({
    operation: "clarify",
    choices: ["Перейти к оплате"],
  });
  await expect(f.answer("Подумаю и решу позже")).resolves.toMatchObject({
    operation: "clarify",
  });
  await expect(f.answer("Перейдём к оплате")).resolves.toMatchObject({
    input: { value: "pay" },
  });
});

it("leaves a correction in the chat for the stage execution", async () => {
  const f = chatDecisionFixture();
  f.messagePage.mockResolvedValue({ entries: [], hasNextPage: false });
  await expect(
    f.classify("Поправьте подпись на изображении"),
  ).resolves.toBeUndefined();
});

it("gives a written approval instruction and shows the consultation limit", () => {
  const notice = customerWorkRateNotice({
    stage: {
      id: "intake",
      name: "Уточнение задачи",
      instruction: "",
      provider: { modelId: "gpt-6.2-astra", reasoning: "medium" },
      actions: [],
    },
    initial: true,
    rates: [
      {
        capability: "text",
        model: "gpt-6.2-astra",
        provider: "openai",
        inputUsdPerMillion: "8",
        outputUsdPerMillion: "40",
        settlementCurrency: "usd",
        workMultiplier: "1.2",
      } as Parameters<typeof customerWorkRateNotice>[0]["rates"][number],
    ],
    currency: { slug: "usd", symbol: "USD" },
    requestMaximum: "2",
  });
  expect(notice).toContain("Тариф за 1 млн токенов модели в USD");
  expect(notice).toContain("GPT-6.2 Astra · medium — вход 9,6, выход 48");
  expect(notice).toContain("За одно обращение — до 2 USD");
  expect(notice).toContain("напишите «Подтверждаю тариф»");
});

function meteredOrderFixture() {
  const task = {
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    customerId: randomUUID(),
    id: randomUUID(),
    orderId: randomUUID(),
    revision: 3,
    stageId: "intake",
    status: "active",
    storeId: randomUUID(),
  } as ITask;
  const currencyId = randomUUID();
  const workPricing = {
    mode: "metered",
    currencyId,
    settlementCurrency: "usd",
    reserveUsd: "0.10",
    inputs: { work_markup_percent: "15" },
  } as const;
  const order = {
    orderId: task.orderId,
    taskId: task.id,
    customerId: task.customerId,
    storeId: task.storeId,
    kind: "individual-service",
    paymentMode: "metered",
    workPricing,
  } as const;
  const funding = {
    payer: "customer",
    currencyId,
    orderFormula: true,
  } as const;
  const event = {
    id: randomUUID(),
    taskId: task.id,
    pending: true,
    kind: "customer-message",
    revision: 2,
    detail: { messageId: randomUUID() },
  } as ITaskEvent;
  const authenticationMe = jest.fn().mockResolvedValue({ authenticated: true });
  const activity = jest.fn();
  const holdRequest = jest.fn();
  const ledger = {};
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const profileId = randomUUID();
  const messageOwners = jest
    .fn()
    .mockResolvedValue([{ variant: "default", subjectId: task.customerId }]);
  const service = new Service({
    repository: {
      withSubjectLock: (_scope: unknown, run: () => Promise<unknown>) => run(),
    },
    authenticationMe,
    workPayment: { holdRequest },
    workLedger: ledger,
    module: { subjectsToSocialModuleProfiles: { find: messageOwners } },
    modules: {
      social: {
        threadsToCrmModuleTasks: { channels: async () => [channel] },
        message: { findById: async () => ({ id: event.detail.messageId }) },
        profilesToMessages: { find: async () => [{ profileId }] },
        threadsToMessages: {
          find: async () => [{ threadId: channel.threadId }],
        },
      },
      crm: {
        task: {
          withTask: (
            _scope: unknown,
            run: (value: ITask) => Promise<unknown>,
          ) => run(task),
          activity,
        },
        tasksToStages: {
          byOperation: async () => undefined,
          findByIdEvent: async () => event,
        },
      },
      ecommerce: {
        order: {
          work: {
            findByOrder: async () => order,
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    channel: () => Promise<{ chatId: string; threadId: string }>;
    recordActivity: (
      customerId: string,
      command: TCustomerWorkCommand,
    ) => Promise<unknown>;
    canFundMessageReply: (
      task: ITask,
      funding: NonNullable<Awaited<ReturnType<Service["workFunding"]>>>,
    ) => Promise<boolean>;
  };
  jest.spyOn(internals, "channel").mockResolvedValue(channel);
  return {
    service,
    internals,
    task,
    funding,
    workPricing,
    event,
    messageOwners,
    activity,
    authenticationMe,
    holdRequest,
    ledger,
  };
}

it("rejects a stale approval command for an issued metered order", async () => {
  const f = meteredOrderFixture();
  await expect(
    f.service.execute(f.task.customerId, {
      operation: "approve-budget",
      operationKey: "web-rate",
      storeId: f.task.storeId,
      taskId: f.task.id,
      priceKey: "c".repeat(64),
      walletId: randomUUID(),
    }),
  ).rejects.toThrow("Work pricing is agreed on the order");
  expect(f.activity).not.toHaveBeenCalled();
  expect(f.holdRequest).not.toHaveBeenCalled();
});

it("queues ordinary buyer input for metered work and reserves the current store amount with an authenticated buyer", async () => {
  const f = meteredOrderFixture();
  const expected = {
    storeId: f.task.storeId,
    taskId: f.task.id,
    orderId: f.task.orderId,
    eventId: f.event.id,
    customerId: f.task.customerId,
    currencyId: f.funding.currencyId,
    amount: "0.10",
  };
  const holdId = randomUUID();
  const ledger = Object.assign(f.ledger, { holds: [] as object[] });
  f.holdRequest.mockImplementation(
    async (target: typeof ledger, request: object) => {
      const hold = { ...request, id: holdId, state: "held" };
      target.holds.push(hold);
      return hold;
    },
  );
  const funding = await f.service.workFunding(f.task);
  expect(funding).toMatchObject({
    payer: "customer",
    workTariff: f.workPricing,
  });
  expect(f.internals.canFundMessageReply(f.task, funding!)).toBe(true);
  await expect(
    f.service.reserveRequest(f.task, f.event, funding!),
  ).resolves.toMatchObject({
    id: holdId,
    state: "held",
    requesterId: f.task.customerId,
  });
  expect(ledger.holds).toEqual([{ ...expected, id: holdId, state: "held" }]);

  f.authenticationMe.mockResolvedValueOnce({ authenticated: false });
  await expect(
    f.service.reserveRequest(f.task, f.event, funding!),
  ).rejects.toThrow("Sign in to pay for work on this order");
  f.messageOwners.mockResolvedValueOnce([
    { variant: "default", subjectId: randomUUID() },
  ]);
  await expect(
    f.service.reserveRequest(f.task, f.event, funding!),
  ).rejects.toThrow("origin belongs to another buyer");
  expect(ledger.holds).toEqual([{ ...expected, id: holdId, state: "held" }]);
});

it("reserves the metered order on an automatic stage event without a buyer message", async () => {
  const f = meteredOrderFixture();
  const holdId = randomUUID();
  const ledger = Object.assign(f.ledger, { holds: [] as object[] });
  f.holdRequest.mockImplementation(
    async (target: typeof ledger, request: object) => {
      const hold = { ...request, id: holdId, state: "held" };
      target.holds.push(hold);
      return hold;
    },
  );
  const funding = await f.service.workFunding(f.task);
  const event = { ...f.event, kind: "stage-entry" as const, detail: {} };
  f.authenticationMe.mockRejectedValue(new Error("No buyer session"));
  await expect(
    f.service.reserveRequest(f.task, event, funding!),
  ).resolves.toMatchObject({
    id: holdId,
    state: "held",
    requesterId: f.task.customerId,
  });
  expect(ledger.holds).toEqual([
    {
      id: holdId,
      state: "held",
      storeId: f.task.storeId,
      taskId: f.task.id,
      orderId: f.task.orderId,
      customerId: f.task.customerId,
      currencyId: f.funding.currencyId,
      eventId: event.id,
      amount: "0.10",
    },
  ]);
});
