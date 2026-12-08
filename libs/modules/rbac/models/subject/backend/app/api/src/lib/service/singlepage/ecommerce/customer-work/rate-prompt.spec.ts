import { randomUUID } from "node:crypto";
import { customerWorkRatePromptKey } from "@sps/rbac/models/subject/sdk/model";
import { Service } from ".";
import { customerWorkRateNotice } from "./utils";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import {
  orderFileReviewInteraction,
  orderFileRevisionPromptKey,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { IModel as ITask } from "@sps/crm/models/task/sdk/model";
import type { IOrderPaymentConversation } from "@sps/ecommerce/models/order/sdk/model";
import type { IModel as ITaskEvent } from "@sps/crm/relations/tasks-to-stages/sdk/model";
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
      social: { chatsToCrmModuleTasks: { channels } },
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
    currentReviewFile: () => Promise<{ previewFileId: string } | undefined>;
    matchesReviewPrompt: (
      task: object,
      channel: object,
      entry: object,
      fileId: string,
    ) => boolean;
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

it("requests details in the thread with the saved review, including older review messages", async () => {
  const f = chatDecisionFixture();
  const fileId = randomUUID();
  const child = { ...f.channel, threadId: randomUUID() };
  f.channels.mockResolvedValue([f.channel, child]);
  const task = {
    id: f.taskId,
    storeId: f.storeId,
    customerId: f.customerId,
    status: "active",
    assigneeKind: "ai",
    assigneeId: "agent",
    stageId: "review",
  } as ITask;
  f.getFunnel.mockResolvedValue({
    definition: {
      stages: [{ id: "review", instruction: "Проверьте черновик" }],
    },
  });
  jest
    .spyOn(f.internals, "currentReviewFile")
    .mockResolvedValue({ previewFileId: fileId });
  jest.spyOn(f.internals, "matchesReviewPrompt").mockResolvedValue(true);
  const post = jest
    .spyOn(f.service, "postOrderNotice")
    .mockResolvedValue(randomUUID());
  const preview = {
    profileId: "agent",
    message: {
      variant: "customer-work",
      workReplyKey: "execution:review",
      metadata: { orderResultFileId: fileId },
      interaction: orderFileReviewInteraction(fileId, true),
    },
  };
  f.messagePage
    .mockResolvedValueOnce({ entries: [], hasNextPage: false })
    .mockResolvedValueOnce({ entries: [f.status], hasNextPage: true })
    .mockResolvedValueOnce({ entries: [preview], hasNextPage: false });
  await f.service.promptForResultChanges(task, fileId);
  expect(post).toHaveBeenCalledWith(
    task,
    {
      key: orderFileRevisionPromptKey(task.id, fileId),
      source: "order-result-revision",
      text: "Что нужно исправить в этом файле? Напишите в чат.",
    },
    { ...child, profileId: "agent" },
  );
});

it("binds a concrete chat correction to the current brief and ignores a superseded version", async () => {
  const f = chatDecisionFixture();
  const fileId = randomUUID();
  const current = jest
    .spyOn(f.internals, "currentReviewFile")
    .mockResolvedValue({ previewFileId: fileId });
  jest
    .spyOn(f.internals, "matchesReviewPrompt")
    .mockImplementation(async (_task, _channel, _entry, id) => id === fileId);
  f.messagePage.mockResolvedValue({
    entries: [
      {
        profileId: "agent",
        message: {
          id: randomUUID(),
          variant: "customer-work",
          workReplyKey: "execution:test",
          description: "Проверьте черновик.",
          metadata: { orderResultFileId: fileId },
          interaction: orderFileReviewInteraction(fileId, true),
        },
      },
    ],
    hasNextPage: false,
  });
  const text = "Добавь в бриф, что в комплекте три плавника.";
  await expect(
    f.classify(text, undefined, undefined, true),
  ).resolves.toMatchObject({
    operation: "decline",
    fileId,
  });
  await expect(
    f.classify("", undefined, undefined, true),
  ).resolves.toBeUndefined();
  current.mockResolvedValue({ previewFileId: randomUUID() });
  await expect(f.classify(text)).resolves.toBeUndefined();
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
  const workTariff = {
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
    workTariff,
  } as const;
  const funding = {
    payer: "customer",
    currencyId,
    orderFormula: true,
  } as const;
  const event = {
    id: randomUUID(),
    taskId: task.id,
    actorId: task.customerId,
    pending: true,
    kind: "customer-message",
    revision: 2,
    detail: { messageId: randomUUID() },
  } as ITaskEvent;
  const authenticationMe = jest.fn().mockResolvedValue({ authenticated: true });
  const activity = jest.fn();
  const holdRequest = jest.fn();
  const ledger = {};
  const service = new Service({
    repository: {
      withSubjectLock: (_scope: unknown, run: () => Promise<unknown>) => run(),
    },
    authenticationMe,
    workPayment: { holdRequest },
    workLedger: ledger,
    modules: {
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
          findById: async () => event,
        },
      },
      ecommerce: {
        order: {
          work: {
            findByOrder: async () => order,
            tariff: () => order.workTariff,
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
  jest.spyOn(internals, "channel").mockResolvedValue({
    chatId: randomUUID(),
    threadId: randomUUID(),
  });
  return {
    service,
    internals,
    task,
    funding,
    workTariff,
    event,
    activity,
    authenticationMe,
    holdRequest,
    ledger,
  };
}

it("rejects a stale approval command for an issued metered order", async () => {
  const f = meteredOrderFixture();
  await expect(
    f.internals.recordActivity(f.task.customerId, {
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

it("queues ordinary buyer input for metered work and reserves the order snapshot with an authenticated buyer", async () => {
  const f = meteredOrderFixture();
  const funding = await f.service.workFunding(f.task);
  expect(funding?.workTariff).toBe(f.workTariff);
  expect(f.internals.canFundMessageReply(f.task, funding!)).toBe(true);
  await f.service.reserveRequest(f.task, f.event, funding!);
  expect(f.holdRequest).toHaveBeenCalledWith(f.ledger, {
    storeId: f.task.storeId,
    taskId: f.task.id,
    orderId: f.task.orderId,
    eventId: f.event.id,
    customerId: f.task.customerId,
    currencyId: f.funding.currencyId,
    amount: "0.10",
    markupPercent: "15",
  });

  f.authenticationMe.mockResolvedValueOnce({ authenticated: false });
  await expect(
    f.service.reserveRequest(f.task, f.event, funding!),
  ).rejects.toThrow("Sign in to pay for work on this order");
  await expect(
    f.service.reserveRequest(
      f.task,
      { ...f.event, actorId: randomUUID() },
      funding!,
    ),
  ).rejects.toThrow("origin belongs to another buyer");
  expect(f.holdRequest).toHaveBeenCalledTimes(1);
});

it("reserves the metered order on an automatic stage event without a buyer message", async () => {
  const f = meteredOrderFixture();
  const funding = await f.service.workFunding(f.task);
  const event = { ...f.event, kind: "stage-entry" as const, actorId: null };
  f.authenticationMe.mockResolvedValue({ authenticated: false });
  await expect(
    f.service.reserveRequest(f.task, event, funding!),
  ).resolves.toMatchObject({
    requesterId: f.task.customerId,
  });
  expect(f.holdRequest).toHaveBeenCalledWith(
    f.ledger,
    expect.objectContaining({
      eventId: event.id,
      amount: "0.10",
      markupPercent: "15",
    }),
  );
  expect(f.authenticationMe).not.toHaveBeenCalled();
});
