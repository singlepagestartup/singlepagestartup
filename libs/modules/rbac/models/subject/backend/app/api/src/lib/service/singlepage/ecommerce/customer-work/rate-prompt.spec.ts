import { randomUUID } from "node:crypto";
import {
  customerWorkRateCallback,
  customerWorkRatePromptKey,
  readCustomerWorkRatePrompt,
} from "@sps/rbac/models/subject/sdk/model";
import { Service } from ".";
import { customerWorkRateNotice } from "./utils";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import {
  orderFileReviewInteraction,
  orderFileRevisionPromptKey,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import type { IModel as ITask } from "@sps/crm/models/task/sdk/model";
import type {
  IOrderPaymentConversation,
  IOrderWorkTariffApproval,
} from "@sps/ecommerce/models/order/sdk/model";
import type {
  IFunnelDefinition,
  IFunnelStage,
  IWorkFunding,
} from "@sps/crm/models/funnel/sdk/model";
import type { IModel as ITaskEvent } from "@sps/crm/relations/tasks-to-stages/sdk/model";
import type {
  ICustomerWorkPrice,
  TCustomerWorkCommand,
} from "@sps/rbac/models/subject/sdk/model";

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
    interaction: {
      inline_keyboard: [
        [
          {
            text: "Подтвердить тариф",
            callback_data: customerWorkRateCallback(messageId),
          },
        ],
      ],
    },
  };
  const delivery = { reciever: "1234", sourceSystemId: "5678", status: "sent" };
  const owners = jest.fn().mockResolvedValue([{ subjectId: customerId }]);
  const members = jest.fn().mockResolvedValue([{ profileId: "buyer-profile" }]);
  const authenticationMe = jest.fn().mockResolvedValue({ authenticated: true });
  const channels = jest.fn().mockResolvedValue([{ chatId, threadId }]);
  const getFunnel = jest.fn().mockResolvedValue({ definition: { stages: [] } });
  const service = new Service({
    authenticationMe,
    module: {
      identity: {
        find: async () => [{ id: "telegram-identity", usage: "login" }],
      },
      subjectsToIdentities: { find: owners },
      subjectsToSocialModuleProfiles: {
        find: async () => [
          { variant: "default", socialModuleProfileId: "buyer-profile" },
        ],
      },
    },
    modules: {
      billing: { paymentIntent: { isProviderAllowed: () => true } },
      crm: {
        task: {
          findById: async () => ({ id: taskId, customerId, storeId }),
          getFunnel,
        },
      },
      notification: { notification: { findById: async () => delivery } },
      social: {
        profilesToChats: { find: members },
        message: { findById: async () => message },
        chat: {
          findById: async () => ({
            id: chatId,
            variant: "telegram",
            sourceSystemId: "1234",
          }),
        },
        chatsToCrmModuleTasks: { channels },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const execute = jest.spyOn(service, "execute").mockResolvedValue({} as never);
  return {
    service,
    execute,
    owners,
    members,
    authenticationMe,
    channels,
    getFunnel,
    customerId,
    message,
    taskId,
    priceKey,
    storeId,
    channel: { chatId, threadId },
    input: {
      messageId,
      telegramChatId: delivery.reciever,
      telegramMessageId: delivery.sourceSystemId,
    },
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
    ) => Promise<boolean>;
    assignedAgentProfile: () => Promise<{ id: string }>;
    messagePage: (
      threadId: string,
      page: { limit: number; offset: number },
    ) => Promise<{ entries: object[]; hasNextPage: boolean }>;
    price: () => Promise<{ key: string; rates: [] }>;
    spendingApproval: () => Promise<undefined>;
    assertRatePrompt: () => Promise<void>;
  };
  jest
    .spyOn(internals, "assignedAgentProfile")
    .mockResolvedValue({ id: "agent" });
  jest
    .spyOn(internals, "price")
    .mockResolvedValue({ key: f.priceKey, rates: [] });
  jest.spyOn(internals, "spendingApproval").mockResolvedValue(undefined);
  const assertRatePrompt = jest
    .spyOn(internals, "assertRatePrompt")
    .mockResolvedValue(undefined);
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
    assertRatePrompt,
    internals,
  };
}

it.each([
  "Подтверждаю",
  "С тарифом ознакомился, условия меня устраивают, подтверждаю",
])(
  "binds an explicit approval to the stored rate through an intervening status notice (%s)",
  async (text) => {
    const f = chatDecisionFixture();
    await expect(f.classify(text)).resolves.toMatchObject({
      operation: "approve-budget",
      messageId: f.message.id,
      priceKey: f.priceKey,
    });
  },
);

it("does not infer authorization from a question, a negation, or an unresolved quote", async () => {
  const f = chatDecisionFixture();
  await expect(f.classify("А как подтвердить тариф?")).resolves.toMatchObject({
    operation: "clarify",
    choices: ["Подтвердить тариф"],
  });
  await expect(f.classify("Подтверждаю", null)).resolves.toBeUndefined();
  await expect(f.classify("Я ещё думаю")).resolves.toMatchObject({
    operation: "clarify",
  });
  await expect(f.classify("Я не подтверждаю")).resolves.toMatchObject({
    operation: "clarify",
  });
});

it("limits a normalized Social reply to the quoted native work prompt", async () => {
  const f = chatDecisionFixture();
  const quote = (messageId: string) => f.classify("Подтверждаю", messageId);
  await expect(quote(randomUUID())).resolves.toBeUndefined();
  await expect(quote(f.message.id)).resolves.toMatchObject({
    operation: "approve-budget",
    messageId: f.message.id,
  });
});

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

it("refuses approval of a replaced tariff", async () => {
  const f = chatDecisionFixture();
  f.assertRatePrompt.mockRejectedValue(
    new Error("Conflict error. The work rate message is no longer current"),
  );
  await expect(f.classify("Подтверждаю")).resolves.toBeUndefined();
});

it("finds the current keyboard beyond a page of status and buyer messages", async () => {
  const f = chatDecisionFixture();
  const reply = "Подтверждаю";
  const buyer = {
    profileId: "buyer-profile",
    message: { description: "Краткое описание компании" },
  };
  f.messagePage
    .mockResolvedValueOnce({ entries: [f.status, buyer], hasNextPage: true })
    .mockResolvedValueOnce({ entries: [f.rate, f.status], hasNextPage: false });
  await expect(f.classify(reply)).resolves.toMatchObject({
    operation: "approve-budget",
    messageId: f.message.id,
  });
  expect(f.messagePage).toHaveBeenNthCalledWith(2, f.channel.threadId, {
    limit: 24,
    offset: 24,
  });
});

it("uses three current agent messages and can retry after a clarification", async () => {
  const f = chatDecisionFixture();
  const earlier = { id: randomUUID(), description: "Назовите вашу задачу." };
  const latest = { id: randomUUID(), description: "Тариф указан выше." };
  const ignored = { id: randomUUID(), description: "Старое сообщение." };
  const clarification = {
    ...f.status.message,
    metadata: withSocialMessageSystemMetadata({
      source: "customer-work-decision-clarification",
    }),
  };
  f.messagePage.mockResolvedValue({
    entries: [
      { profileId: "agent", message: ignored },
      { profileId: "agent", message: earlier },
      f.rate,
      { profileId: "different-author", message: ignored },
      { profileId: "agent", message: latest },
      { profileId: "agent", message: clarification },
    ],
    hasNextPage: false,
  });

  await expect(f.classify("А что дальше")).resolves.toMatchObject({
    operation: "clarify",
    choices: ["Подтвердить тариф"],
  });
  await expect(f.classify("С тарифом согласен")).resolves.toMatchObject({
    operation: "approve-budget",
    messageId: f.message.id,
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

it("uses one saved Social message and buyer scope to approve the delivered Telegram rate", async () => {
  const f = fixture();
  await f.service.approveRateFromTelegram(f.input);
  expect(f.execute).toHaveBeenCalledWith(f.customerId, {
    operation: "approve-budget",
    operationKey: f.message.id,
    messageId: f.message.id,
    storeId: f.storeId,
    taskId: f.taskId,
    priceKey: f.priceKey,
  });
  expect(
    readCustomerWorkRatePrompt({ ...f.message, id: randomUUID() }),
  ).toBeUndefined();
  expect(
    Buffer.byteLength(
      f.message.interaction.inline_keyboard[0][0].callback_data,
    ),
  ).toBeLessThanOrEqual(64);
});

it("refuses copied callbacks before authorizing any work", async () => {
  const f = fixture();
  await expect(
    f.service.approveRateFromTelegram({
      ...f.input,
      telegramMessageId: "9012",
    }),
  ).rejects.toThrow("The delivered work rate is unavailable");
  f.owners.mockResolvedValueOnce([]);
  await expect(f.service.approveRateFromTelegram(f.input)).rejects.toThrow(
    "The delivered work rate is unavailable",
  );
  f.members.mockResolvedValueOnce([]);
  await expect(f.service.approveRateFromTelegram(f.input)).rejects.toThrow(
    "The delivered work rate is unavailable",
  );
  f.authenticationMe.mockResolvedValueOnce({ authenticated: false });
  await expect(f.service.approveRateFromTelegram(f.input)).rejects.toThrow(
    "The delivered work rate is unavailable",
  );
  expect(f.execute).not.toHaveBeenCalled();
});

it("explains the reserve separately from the final USD charge", () => {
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
    requestReserve: "2",
  });
  expect(notice.text).toContain("Тариф за 1 млн токенов модели в USD");
  expect(notice.text).toContain("GPT-6.2 Astra · medium — вход 9,6, выход 48");
  expect(notice.text).toContain("резервируется 2 USD");
  expect(notice.text).toContain(
    "Если работа стоит дороже, спишется полная сумма",
  );
  expect(notice.text).not.toContain("За одно обращение — до");
});

function orderTariffFixture() {
  const payerWalletId = randomUUID();
  const customerId = randomUUID();
  const currencyId = randomUUID();
  const task = {
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    customerId,
    id: randomUUID(),
    orderId: randomUUID(),
    revision: 3,
    stageId: "terms",
    status: "active",
    storeId: randomUUID(),
  } as ITask;
  const gate = {
    id: "terms",
    name: "Условия",
    output: "chat",
    evidenceInstruction: "Клиент подтвердил показанный тариф",
    actions: [{ actors: ["ai"], evidence: ["model-result"] }],
    waiting: { expectedEvent: "message" },
    workFunding: { payerSubjectId: randomUUID(), currencyId },
  };
  const funding = {
    payer: "customer",
    currencyId,
    orderFormula: true,
    workTariff: { reserveUsd: "0.10" },
  } as const;
  const modelStage = (id: string) => ({
    id,
    name: "Оплачиваемая работа",
    workFunding: { payer: "customer", currencyId, orderFormula: true },
  });
  const definition = {
    initialStageId: gate.id,
    progression: "linear",
    stages: [gate, modelStage("draft"), modelStage("review")],
  };
  const wallet = {
    payerWalletId,
    recipientWalletId: randomUUID(),
    recipientSubjectId: randomUUID(),
    revenueAssignmentId: randomUUID(),
    bankStoreId: randomUUID(),
  };
  const authenticated = jest.fn().mockResolvedValue({ authenticated: true });
  const approveWallets = jest.fn().mockResolvedValue(wallet);
  const legacyActivity = jest.fn();
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  let saved: (IOrderWorkTariffApproval & { payerWalletId: string }) | undefined;
  const recordTariffApproval = jest.fn(
    async (
      _scope: unknown,
      tariffApproval: IOrderWorkTariffApproval,
      payer: string,
    ) => {
      saved = { ...tariffApproval, payerWalletId: payer };
      return true;
    },
  );
  const service = new Service({
    repository: {
      withSubjectLock: (_scope: unknown, run: () => Promise<unknown>) => run(),
    },
    authenticationMe: authenticated,
    workPayment: { approveWallets },
    modules: {
      crm: {
        task: {
          withTask: (
            _scope: unknown,
            run: (value: ITask) => Promise<unknown>,
          ) => run(task),
          getFunnel: async () => ({ definition }),
          activity: legacyActivity,
        },
        tasksToStages: {
          byOperation: async () => undefined,
          stageStates: async () => ({
            terms: "current",
            draft: "pending",
            review: "pending",
          }),
        },
      },
      ecommerce: {
        order: {
          work: {
            findTariffApproval: async () => saved,
            recordTariffApproval,
          },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    channel: () => Promise<typeof channel>;
    price: (
      task: ITask,
      funding: IWorkFunding,
      stageId: string,
    ) => Promise<ICustomerWorkPrice>;
    tariffApprovalGate: (
      task: ITask,
      definition: IFunnelDefinition,
    ) => Promise<{
      stage: IFunnelStage;
      target: IFunnelStage;
      paidStages: IFunnelStage[];
    }>;
    orderTariffPrice: (
      task: ITask,
      definition: IFunnelDefinition,
      gate: {
        stage: IFunnelStage;
        target: IFunnelStage;
        paidStages: IFunnelStage[];
      },
    ) => Promise<
      ICustomerWorkPrice & { stageRates: Array<{ priceKey: string }> }
    >;
    approvedOrderTariff: (
      task: ITask,
      funding: IWorkFunding,
      key: string,
    ) => Promise<unknown>;
    queueMessageReply: (
      task: ITask,
      event: ITaskEvent,
      channel: object,
    ) => Promise<void>;
    recordActivity: (
      customerId: string,
      command: TCustomerWorkCommand,
      author?: undefined,
      token?: undefined,
      deferredCheckout?: undefined,
      confirmation?: { event: ITaskEvent },
    ) => Promise<unknown>;
  };
  jest.spyOn(internals, "channel").mockResolvedValue(channel);
  jest.spyOn(service, "workFunding").mockResolvedValue(funding as never);
  jest.spyOn(service, "view").mockResolvedValue({} as never);
  jest
    .spyOn(internals, "price")
    .mockImplementation(async (_task, _funding, stageId) => ({
      key: stageId,
      rates: [
        {
          model: stageId,
          capability: "text",
          settlementCurrency: "usd",
          inputUsdPerMillion: "1",
          outputUsdPerMillion: "2",
          workMultiplier: "1",
        } as ICustomerWorkPrice["rates"][number],
      ],
    }));
  const invokeApproval = internals.recordActivity.bind(service);
  const sendMessage = jest
    .spyOn(internals, "recordActivity")
    .mockResolvedValue({});
  const queueMessageReply = jest
    .spyOn(internals, "queueMessageReply")
    .mockResolvedValue();
  const funnelDefinition = definition as unknown as IFunnelDefinition;
  return {
    task,
    funding,
    wallet,
    authenticated,
    approveWallets,
    recordTariffApproval,
    legacyActivity,
    invokeApproval,
    sendMessage,
    queueMessageReply,
    approval: (key: string) =>
      internals.approvedOrderTariff(task, funding, key),
    price: async () => {
      const currentGate = await internals.tariffApprovalGate(
        task,
        funnelDefinition,
      );
      return internals.orderTariffPrice(task, funnelDefinition, currentGate);
    },
  };
}

it("records one agreement for all quoted stages and submits one ordinary buyer message", async () => {
  const f = orderTariffFixture();
  const price = await f.price();
  expect(price.stageRates.map(({ priceKey }) => priceKey)).toEqual([
    "draft",
    "review",
  ]);
  expect(price.rates.map(({ model }) => model)).toEqual(["draft", "review"]);
  const command = {
    operation: "approve-budget" as const,
    operationKey: "web-rate",
    storeId: f.task.storeId,
    taskId: f.task.id,
    priceKey: price.key,
    walletId: f.wallet.payerWalletId,
  };

  await f.invokeApproval(f.task.customerId, command);
  await f.invokeApproval(f.task.customerId, command);

  expect(f.recordTariffApproval).toHaveBeenCalledTimes(1);
  expect(f.recordTariffApproval).toHaveBeenCalledWith(
    {
      customerId: f.task.customerId,
      orderId: f.task.orderId,
      storeId: f.task.storeId,
      taskId: f.task.id,
    },
    expect.objectContaining({
      priceKey: price.key,
      stageTerms: [
        {
          priceKey: "draft",
          rates: [
            expect.objectContaining({ model: "draft", input: "0.000001" }),
          ],
        },
        {
          priceKey: "review",
          rates: [
            expect.objectContaining({ model: "review", output: "0.000002" }),
          ],
        },
      ],
    }),
    f.wallet.payerWalletId,
  );
  expect(f.legacyActivity).not.toHaveBeenCalled();
  expect(f.sendMessage).toHaveBeenCalledTimes(1);
  expect(f.sendMessage).toHaveBeenCalledWith(
    f.task.customerId,
    expect.objectContaining({
      operation: "message",
      operationKey: expect.stringMatching(/^confirmed-work-rate:[a-f0-9]{64}$/),
      text: "Подтверждаю тариф",
    }),
    undefined,
    undefined,
    undefined,
    {},
  );
  await expect(f.approval("review")).resolves.toMatchObject({
    budgetWallets: f.wallet,
  });
  await expect(f.approval("unquoted-model")).resolves.toBeUndefined();

  f.approveWallets.mockResolvedValue({
    ...f.wallet,
    bankStoreId: randomUUID(),
  });
  await expect(f.approval("review")).resolves.toBeUndefined();
});

it("queues the buyer's existing chat confirmation and rejects unauthenticated approval", async () => {
  const f = orderTariffFixture();
  const price = await f.price();
  const command = {
    operation: "approve-budget" as const,
    operationKey: "chat-rate",
    storeId: f.task.storeId,
    taskId: f.task.id,
    priceKey: price.key,
  };
  const event = {
    taskId: f.task.id,
    actorId: f.task.customerId,
    kind: "customer-message",
    detail: { messageId: randomUUID() },
  } as ITaskEvent;
  f.authenticated.mockResolvedValueOnce({ authenticated: false });
  await expect(f.invokeApproval(f.task.customerId, command)).rejects.toThrow(
    "Sign in",
  );
  await f.invokeApproval(
    f.task.customerId,
    command,
    undefined,
    undefined,
    undefined,
    { event },
  );
  expect(f.queueMessageReply).toHaveBeenCalledWith(
    f.task,
    event,
    expect.any(Object),
  );
  expect(f.sendMessage).not.toHaveBeenCalled();
  expect(f.legacyActivity).not.toHaveBeenCalled();
});
