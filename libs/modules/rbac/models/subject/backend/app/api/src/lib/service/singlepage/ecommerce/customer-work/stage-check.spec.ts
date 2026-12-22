/**
 * BDD Suite: paid stage decisions for service orders.
 * Given: a published funnel, an assigned employee and evidence from the order and conversation.
 * When: the employee checks a customer's input against the current stage.
 * Then: the provider sees the permitted work and transitions, and CRM applies verified decisions.
 */
import { randomUUID } from "node:crypto";
import { jsPDF } from "jspdf";
import {
  customerWorkReplyFailureNoticeKey,
  executionReplyKeys,
} from "@sps/rbac/models/subject/sdk/model";
import { sendWork } from "@sps/shared-third-parties";
import { withSocialMessageSystemMetadata } from "@sps/social/models/message/sdk/model";
import { Service } from ".";
import { stageDecisionRequestDigest } from "./utils";

it("requires a verified payment from the same order before the assigned agent advances", async () => {
  const task = {
    id: randomUUID(),
    orderId: randomUUID(),
    customerId: randomUUID(),
    storeId: randomUUID(),
    assigneeId: randomUUID(),
    stageId: "draft",
    revision: 8,
    assigneeKind: "ai",
    assignmentRevision: 1,
    publicationId: null,
  };
  const payment = { id: randomUUID() };
  const stage = { id: "draft", name: "Draft", invoiceAfterResult: true };
  const next = { id: "review", name: "Review" };
  const stages = [
    { id: "insertedBefore" },
    stage,
    { id: "archived", archived: true },
    next,
  ];
  const event = {
    id: randomUUID(),
    kind: "customer-work-resumed",
    actorKind: "system",
    pending: true,
    detail: {
      messageId: "payment-notice",
      evidence: { kind: "external-event", referenceId: payment.id },
    },
  };
  const order = {
    kind: "individual-service",
    orderId: task.orderId,
    taskId: task.id,
    customerId: task.customerId,
    storeId: task.storeId,
    files: [],
    paid: payment,
  };
  const findByOrder = jest.fn().mockResolvedValue(order);
  const transition = jest.fn().mockResolvedValue({
    applied: true,
    task: { ...task, stageId: next.id, status: "active" },
  });
  const queueEntry = jest.fn();
  const linkQueuedEntry = jest.fn();
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(),
    executionStages: { link: jest.fn(), create: linkQueuedEntry },
    modules: {
      crm: {
        task: {
          assignmentForWork: async (current: object) => current,
          getWork: async () => ({
            task,
            stage,
            isServiceOrder: true,
            stageStates: {
              insertedBefore: "pending",
              archived: "pending",
              review: "pending",
            },
          }),
          getFunnel: async () => ({ definition: { stages } }),
          withTask: (_: unknown, run: (current: object) => Promise<unknown>) =>
            run(task),
          applyStageDecision: transition,
        },
        tasksToStages: {
          findByIdEvent: async () => event,
          findEvents: async () => [],
          stateForTask: async () => ({
            id: "entered",
            variant: "current",
            revision: 9,
          }),
        },
      },
      ecommerce: {
        storesToOrders: { find: async () => [{ storeId: task.storeId }] },
        order: {
          work: { findByOrder },
          findById: async () => ({ status: "new" }),
        },
        ordersToProducts: {
          findSelection: async () => [
            {
              orderId: task.orderId,
              productId: "lamp",
              offerId: "bronze",
              quantity: 2,
            },
          ],
        },
        product: {
          find: async () => [{ id: "lamp", title: { en: "Desk lamp" } }],
        },
        storesToProducts: {
          find: async () => [
            {
              id: "bronze",
              productId: "lamp",
              storeId: task.storeId,
              configurationKey: "Bronze",
            },
          ],
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const privateService = service as unknown as {
    requireInputEvent: () => Promise<typeof event>;
    acceptsWorkInput: () => Promise<boolean>;
    storeWorker: () => Promise<boolean>;
    replyChannel: () => Promise<{ threadId: string }>;
    customerProfiles: () => Promise<Set<string>>;
    threadHistoryThroughMessage: () => Promise<unknown[]>;
    queueStageEntry: typeof queueEntry;
  };
  jest.spyOn(privateService, "requireInputEvent").mockResolvedValue(event);
  jest.spyOn(privateService, "acceptsWorkInput").mockResolvedValue(true);
  jest.spyOn(privateService, "storeWorker").mockResolvedValue(true);
  jest
    .spyOn(privateService, "replyChannel")
    .mockResolvedValue({ threadId: "thread" });
  jest.spyOn(privateService, "customerProfiles").mockResolvedValue(new Set());
  jest
    .spyOn(privateService, "threadHistoryThroughMessage")
    .mockResolvedValue([]);
  jest.spyOn(privateService, "queueStageEntry").mockResolvedValue(undefined);
  jest
    .spyOn(service, "assignStageEmployee")
    .mockImplementation(async (task) => task);
  jest
    .spyOn(service, "workFunding")
    .mockResolvedValue({ payer: "store-owner", currencyId: randomUUID() });
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: 1,
    eventId: event.id,
  };
  const decision = {
    stageId: stage.id,
    publicationId: null,
    outcome: "advance_reply" as const,
  };
  expect(await service.shouldCheckMessageStage(input)).toBe("check-only");
  for (const unverified of [
    { ...order, paid: null },
    { ...order, customerId: randomUUID() },
  ]) {
    findByOrder.mockResolvedValue(unverified);
    const unpaidDecision = await service.stageCheckContext(input);
    expect(JSON.parse(unpaidDecision.messages[0].content)).toMatchObject({
      verifiedState: { paid: false },
    });
    await expect(
      service.completeStageCheck(input, randomUUID(), decision),
    ).resolves.toBe(false);
  }
  expect(transition).not.toHaveBeenCalled();
  findByOrder.mockResolvedValue(order);
  const paidDecision = await service.stageCheckContext(input);
  expect(JSON.parse(paidDecision.messages[0].content)).toMatchObject({
    verifiedState: { paid: true },
    catalog: expect.stringContaining(
      '"product":"Desk lamp","variant":"Bronze","quantity":2',
    ),
  });
  expect(paidDecision.decision.choices.map(({ value }) => value)).toEqual([
    "stay",
    "advance_reply",
  ]);
  await expect(
    service.completeStageCheck(input, randomUUID(), {
      ...decision,
      outcome: "cancel",
    }),
  ).resolves.toBe(false);
  expect(transition).not.toHaveBeenCalled();
  const decisionId = randomUUID();
  await expect(
    service.completeStageCheck(input, decisionId, decision),
  ).resolves.toBe(true);
  expect(transition).toHaveBeenCalledWith(
    expect.objectContaining({
      decision: "advance",
      stageId: stage.id,
      destinationStageId: next.id,
    }),
    event.id,
    undefined,
  );
  expect(linkQueuedEntry).toHaveBeenCalledWith({
    data: {
      executionId: decisionId,
      crmModuleTaskStageId: "entered",
      appliedRevision: 9,
      variant: "queued-stage-entry",
    },
  });

  // When payment is the final stage, the same verified event closes the task.
  stages.pop();
  const finalCheck = await service.stageCheckContext(input);
  expect(finalCheck.decision.choices.map(({ value }) => value)).toEqual([
    "stay",
    "complete",
  ]);
  transition.mockResolvedValueOnce({
    applied: true,
    task: { ...task, status: "closed", outcome: "completed" },
  });
  await expect(
    service.completeStageCheck(input, randomUUID(), {
      ...decision,
      outcome: "complete",
    }),
  ).resolves.toBe(true);
  expect(transition).toHaveBeenLastCalledWith(
    expect.objectContaining({
      decision: "advance",
      destinationStageId: undefined,
    }),
    event.id,
    undefined,
  );
  expect(linkQueuedEntry).toHaveBeenCalledTimes(1);
});

it("discards a production decision if the next stage changed during the call", async () => {
  const stage = { id: "concept", output: "chat" };
  const first = { id: "first", name: "Production", output: "image" };
  const second = { ...first, id: "second" };
  const task = {
    id: randomUUID(),
    customerId: randomUUID(),
    storeId: randomUUID(),
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    assignmentRevision: 1,
    stageId: stage.id,
    publicationId: randomUUID(),
    revision: 1,
  };
  const messageId = randomUUID();
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    messageId,
    eventId: messageId,
  };
  const getFunnel = jest.fn();
  const applyStageDecision = jest.fn().mockResolvedValue({ applied: false });
  const service = new Service({
    modules: {
      crm: {
        task: {
          withTask: (_input: unknown, run: (current: object) => unknown) =>
            run(task),
          assignmentForWork: async () => task,
          getFunnel,
          getWork: async () => ({
            task,
            stage,
            isServiceOrder: true,
            stageStates: { first: "pending", second: "pending" },
          }),
          applyStageDecision,
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  jest.spyOn(service, "requireInputEvent").mockResolvedValue({
    id: messageId,
    kind: "customer-message",
    pending: true,
    detail: { messageId },
  } as never);
  const initialRevision = 5;
  const selected = {
    stageId: stage.id,
    publicationId: task.publicationId,
    outcome: "advance_result" as const,
    configurationDigest: stageDecisionRequestDigest(
      initialRevision,
      stage.id,
      first.id,
    ),
  };

  getFunnel.mockResolvedValue({
    revision: initialRevision,
    definition: { stages: [stage, first, second] },
  });
  await service.completeStageCheck(input, randomUUID(), selected);
  expect(applyStageDecision).toHaveBeenCalledWith(
    expect.objectContaining({ destinationStageId: first.id }),
    undefined,
    messageId,
  );
  applyStageDecision.mockClear();

  for (const changedFunnel of [
    { revision: initialRevision, stages: [stage, second, first] },
    { revision: initialRevision + 1, stages: [stage, first, second] },
  ]) {
    getFunnel.mockResolvedValue({
      revision: changedFunnel.revision,
      definition: { stages: changedFunnel.stages },
    });
    await expect(
      service.completeStageCheck(input, randomUUID(), selected),
    ).resolves.toBe("configuration-changed");
  }
  expect(applyStageDecision).not.toHaveBeenCalled();
});

it.each([
  {
    output: "image",
    entered: true,
    requestText: "давай первый вариант",
    choice: "advance_result",
  },
  {
    output: "image",
    entered: false,
    requestText: "а какой максимальны размер можно сделать?",
    choice: "stay_reply",
    failure: "size",
  },
  {
    output: "image",
    entered: false,
    requestText: "Делай 2048×2048.",
    choice: "stay_result",
    failure: "size",
  },
  {
    output: "image",
    entered: false,
    requestText: "Какие размеры поддерживает модель?",
    choice: "stay_reply",
    failure: "size",
    laterReply: "Я могу уточнить форматы, которые поддерживает модель.",
  },
  {
    output: "pdf",
    entered: false,
    requestText: "Сколько страниц будет в каталоге?",
    choice: "stay_reply",
  },
  {
    output: "pdf",
    entered: false,
    requestText: "Содержание согласовано. Собери каталог в PDF и пришли.",
    choice: "stay_result",
  },
])(
  "offers the $choice route for $output work through native Decisions ($requestText)",
  async ({ output, entered, requestText, choice, failure, laterReply }) => {
    const selection = {
      id: "selection",
      name: "Выбор концепции",
      output: "chat",
      instruction: "Предложи варианты и получи выбор заказчика.",
      evidenceInstruction: "Заказчик выбрал один из вариантов.",
      missingDataInstruction: "Уточни, какой вариант подходит.",
    };
    const production = {
      id: "production",
      name: "Изготовление результата",
      output,
      instruction: "Изготовь и отправь согласованный результат.",
      evidenceInstruction: "Результат отправлен и согласован.",
    };
    const stage = entered ? selection : production;
    const funnelRevision = 12;
    const task = {
      id: randomUUID(),
      customerId: randomUUID(),
      storeId: randomUUID(),
      assigneeId: randomUUID(),
      stageId: stage.id,
      assignmentRevision: 1,
    };
    const profileId = randomUUID();
    const messageId = randomUUID();
    const event = {
      id: randomUUID(),
      kind: "customer-message",
      pending: true,
      detail: { messageId },
    };
    const failedEventId = randomUUID();
    const failureMessageId = randomUUID();
    const history = [
      {
        message: {
          id: randomUUID(),
          description: "Могу выполнить первый вариант.",
        },
        profileId: randomUUID(),
      },
      ...(failure
        ? [
            {
              message: {
                id: failureMessageId,
                description: "Модель отклонила запрошенный размер.",
                variant: "customer-work",
                workReplyKey: customerWorkReplyFailureNoticeKey(failedEventId),
                metadata: withSocialMessageSystemMetadata({
                  source: "rbac.work-reply-failure",
                  metadata: { customerWorkReplyFailure: failure },
                }),
              },
              profileId: randomUUID(),
            },
          ]
        : []),
      ...(laterReply
        ? [
            {
              message: { id: randomUUID(), description: laterReply },
              profileId: randomUUID(),
            },
          ]
        : []),
      { message: { id: messageId, description: requestText }, profileId },
    ];
    const service = new Service({
      modules: {
        crm: {
          task: {
            getFunnel: async () => ({
              revision: funnelRevision,
              definition: { stages: [selection, production] },
            }),
            getWork: async () => ({
              task,
              stage,
              isServiceOrder: true,
              stageStates: { production: entered ? "pending" : "current" },
            }),
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    const work = service as unknown as {
      requireInputEvent: () => Promise<typeof event>;
      storeWorker: () => Promise<boolean>;
      replyChannel: () => Promise<{ threadId: string }>;
      customerProfiles: () => Promise<Set<string>>;
      threadHistoryThroughMessage: () => Promise<typeof history>;
    };
    jest.spyOn(work, "requireInputEvent").mockResolvedValue(event);
    jest.spyOn(work, "storeWorker").mockResolvedValue(true);
    jest
      .spyOn(work, "replyChannel")
      .mockResolvedValue({ threadId: randomUUID() });
    jest
      .spyOn(work, "customerProfiles")
      .mockResolvedValue(new Set([profileId]));
    jest.spyOn(work, "threadHistoryThroughMessage").mockResolvedValue(history);
    jest.spyOn(service, "requesterId").mockResolvedValue(task.customerId);
    jest
      .spyOn(service, "workFunding")
      .mockResolvedValue({ payer: "store-owner", currencyId: randomUUID() });

    const context = await service.stageCheckContext({
      taskId: task.id,
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      eventId: event.id,
      assignmentRevision: task.assignmentRevision,
    });
    expect(context.stageDecisionRequestDigest).toBe(
      stageDecisionRequestDigest(
        funnelRevision,
        stage.id,
        entered ? production.id : undefined,
      ),
    );
    const fetchDecision = jest.fn(async (_url: unknown, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      const systemContext = JSON.parse(body.input[0].content);
      expect(systemContext).toMatchObject({
        currentStage: {
          output: stage.output,
          onEntryOrWork: stage.instruction,
          exitCondition: stage.evidenceInstruction,
        },
        nextStage: entered
          ? {
              output,
              onEntryOrWork: production.instruction,
              exitCondition: production.evidenceInstruction,
            }
          : null,
        verifiedState: {
          fileExists: false,
          paid: false,
          recentReplyFailure: failure
            ? { reason: failure, sourceId: failedEventId }
            : null,
        },
      });
      const transcript = body.input
        .slice(1)
        .map(({ content }: { content: string }) => JSON.parse(content));
      expect(
        transcript.map(({ messageId }: { messageId: string }) => messageId),
      ).not.toContain(failureMessageId);
      if (laterReply) {
        expect(systemContext.verifiedState).not.toHaveProperty("lastAttempt");
        expect(body.questions[0].instructions).toMatch(
          /failure notice.*historical context/s,
        );
        expect(transcript.at(-2)).toMatchObject({
          speaker: "employee",
          text: laterReply,
        });
      }
      expect(JSON.parse(body.input.at(-1).content)).toMatchObject({
        speaker: "customer",
        text: requestText,
      });
      expect(body.questions[0].choices).toContainEqual({
        value: choice,
        description: expect.any(String),
      });
      return Response.json(
        {
          model: body.model,
          answers: [
            {
              type: "choice",
              name: body.questions[0].name,
              choice,
              probabilities: [{ value: choice, probability: 1 }],
              confidence: 1,
            },
          ],
          usage: {
            input_tokens: 100,
            input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
            output_tokens: 0,
          },
        },
        { headers: { "x-request-id": "stage-decision-fixture" } },
      );
    });
    const response = await sendWork(
      {
        provider: "openai",
        model: "gpt-6-luna",
        capability: "decision",
        messages: context.messages,
        decision: context.decision,
        maxOutputTokens: 100,
        inputUsdPerMillion: "0.10",
        outputUsdPerMillion: "0",
      },
      "fixture-key",
      fetchDecision,
    );
    expect(response).toMatchObject({
      text: JSON.stringify({ route: choice }),
      usage: { usd: "0.00001" },
    });
    expect(fetchDecision).toHaveBeenCalledTimes(1);
    expect(fetchDecision).toHaveBeenCalledWith(
      "https://api.openai.com/v1/decisions",
      expect.anything(),
    );
  },
);

it.each([
  {
    outcome: "advance_entry",
    next: { id: "await-payment", behavior: "external-event" },
  },
  { outcome: "advance_result", next: { id: "draw", output: "image" } },
  {
    outcome: "advance_reply",
    next: { id: "invoice", output: "chat", invoiceAfterResult: true },
  },
] as const)(
  "records $outcome and keeps a same-message result pending until delivery",
  async ({ outcome, next }) => {
    const stage =
      outcome === "advance_reply"
        ? { id: "draft", output: "image" }
        : { id: "brief", output: "chat" };
    const task = {
      id: randomUUID(),
      orderId: randomUUID(),
      customerId: randomUUID(),
      storeId: randomUUID(),
      stageId: stage.id,
      revision: 3,
      assigneeId: randomUUID(),
      assigneeKind: "ai",
      assignmentRevision: 1,
      publicationId: null,
      status: "active",
    };
    const event = {
      id: randomUUID(),
      taskId: task.id,
      kind: "customer-message",
      pending: true,
      assignmentRevision: 1,
      detail: { messageId: randomUUID() },
    };
    const transitioned = { ...task, stageId: next.id };
    const apply = jest
      .fn()
      .mockResolvedValue({ task: transitioned, applied: true });
    const profile = { id: randomUUID() };
    const markRead = jest.fn();
    const link = jest.fn();
    const requestFixedResultPayment = jest.fn();
    const findByOrder = jest.fn();
    const service = new Service({
      executionStages: { link },
      modules: {
        ecommerce: {
          order: { work: { findByOrder, requestFixedResultPayment } },
        },
        social: { profilesToMessages: { markRead } },
        crm: {
          task: {
            withTask: (
              _scope: unknown,
              run: (value: typeof task) => Promise<unknown>,
            ) => run(task),
            assignmentForWork: async () => task,
            getWork: async () => ({
              task,
              stage,
              isServiceOrder: true,
              stageStates: { [next.id]: "pending" },
            }),
            getFunnel: async () => ({ definition: { stages: [stage, next] } }),
            applyStageDecision: apply,
          },
          tasksToStages: {
            findByIdEvent: async () => event,
            stateForTask: async () => ({
              id: "next-stage-state",
              revision: 4,
              variant: "current",
            }),
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    const internals = service as unknown as {
      requireInputEvent: () => Promise<typeof event>;
      replyChannel: () => Promise<{ chatId: string }>;
      assignedAgentProfile: () => Promise<typeof profile>;
      readyStageEntry: () => Promise<{ chatId: string } | undefined>;
      customerProfiles: () => Promise<Set<string>>;
      messages: () => Promise<unknown[]>;
      threadHistoryThroughMessage: () => Promise<unknown[]>;
      isExecutionOutput: () => Promise<boolean>;
    };
    jest.spyOn(internals, "requireInputEvent").mockResolvedValue(event);
    jest
      .spyOn(internals, "replyChannel")
      .mockResolvedValue({ chatId: "original-chat" });
    jest.spyOn(internals, "assignedAgentProfile").mockResolvedValue(profile);
    jest
      .spyOn(internals, "readyStageEntry")
      .mockResolvedValue(
        outcome === "advance_reply" ? undefined : { chatId: "original-chat" },
      );
    jest
      .spyOn(service, "assignStageEmployee")
      .mockImplementation(async (task) => task);
    const queueEntry = jest
      .spyOn(service, "queueStageEntry")
      .mockResolvedValue(undefined);
    const input = {
      taskId: task.id,
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      eventId: event.id,
      assignmentRevision: 1,
    };
    const resultId = randomUUID();
    const file = { id: randomUUID(), previewFileId: randomUUID() };
    if (outcome === "advance_reply") {
      const approval = {
        profileId: randomUUID(),
        message: { id: event.detail.messageId, description: "Approved" },
      };
      const preview = {
        id: randomUUID(),
        variant: "customer-work",
        workReplyKey: "attempt:" + randomUUID(),
        metadata: {
          orderResultFileId: file.previewFileId,
          customerWorkAttachments: [
            {
              id: file.previewFileId,
              name: "cover.png",
              mimeType: "image/png",
              digest: "a".repeat(64),
            },
          ],
        },
      };
      const order = {
        taskId: task.id,
        orderId: task.orderId,
        customerId: task.customerId,
        storeId: task.storeId,
        kind: "individual-service",
        workPricing: { mode: "fixed-result" },
        files: [file],
      };
      jest.spyOn(internals, "messages").mockResolvedValue([approval]);
      jest
        .spyOn(internals, "customerProfiles")
        .mockResolvedValue(new Set([approval.profileId]));
      jest
        .spyOn(internals, "threadHistoryThroughMessage")
        .mockResolvedValue([{ message: preview }, approval]);
      jest.spyOn(internals, "isExecutionOutput").mockResolvedValue(true);
      jest
        .spyOn(service, "requesterId")
        .mockResolvedValueOnce(randomUUID())
        .mockResolvedValue(task.customerId);
      for (const invalid of [
        order, // The first reply belongs to a different customer.
        { ...order, customerId: randomUUID() },
        {
          ...order,
          files: [file, { id: randomUUID(), previewFileId: randomUUID() }],
        },
        { ...order, files: [{ ...file, invalidatedByCartEdit: true }] },
      ]) {
        findByOrder.mockResolvedValue(invalid);
        await expect(
          service.completeStageCheck(input, resultId, {
            stageId: stage.id,
            publicationId: null,
            outcome,
          }),
        ).resolves.toBe(false);
      }
      expect(apply).not.toHaveBeenCalled();
      expect(requestFixedResultPayment).not.toHaveBeenCalled();
      findByOrder.mockResolvedValue(order);
    }
    await expect(
      service.completeStageCheck(input, resultId, {
        stageId: stage.id,
        publicationId: null,
        outcome,
      }),
    ).resolves.toBe(true);
    expect(apply).toHaveBeenCalledWith(
      expect.objectContaining({ destinationStageId: next.id }),
      event.id,
      undefined,
    );
    expect(link).toHaveBeenCalledWith({
      executionId: resultId,
      crmModuleTaskStageId: "next-stage-state",
      ...(outcome === "advance_result" && { appliedRevision: 4 }),
    });
    if (outcome === "advance_reply") {
      expect(requestFixedResultPayment).toHaveBeenCalledTimes(1);
      expect(requestFixedResultPayment).toHaveBeenCalledWith({
        orderId: task.orderId,
        customerId: task.customerId,
        storeId: task.storeId,
        taskId: task.id,
        fileId: file.id,
      });
      expect(queueEntry).not.toHaveBeenCalled();
    } else if (outcome === "advance_result") {
      expect(queueEntry).not.toHaveBeenCalled();
      expect(markRead).not.toHaveBeenCalled();
    } else {
      expect(queueEntry).toHaveBeenCalledWith(transitioned, event.id);
      expect(markRead.mock.calls).toEqual([
        [{ profileId: profile.id, messageId: event.detail.messageId }],
      ]);
    }
  },
);

it.each(["metered", "fixed-result"])(
  "checks the exact order file attached by the current stage executor for %s",
  async (paymentMode) => {
    const task = {
      id: randomUUID(),
      orderId: randomUUID(),
      storeId: randomUUID(),
      customerId: randomUUID(),
      assigneeId: randomUUID(),
    };
    const stage = { id: "draft", output: "pdf" };
    const file = {
      id: randomUUID(),
      previewFileId: randomUUID(),
      originalFileId: randomUUID(),
    };
    const order = {
      ...task,
      taskId: task.id,
      kind: "individual-service",
      paymentMode,
      paid: null,
      files: [file],
    };
    const message = (id: string) => ({
      message: {
        id,
        variant: "customer-work",
        workReplyKey: "attempt:" + randomUUID(),
        metadata: {
          orderResultFileId: id,
          customerWorkAttachments: [
            {
              id,
              name: "report.pdf",
              mimeType: "application/pdf",
              digest: "a".repeat(64),
            },
          ],
        },
      },
    });
    const service = new Service({
      modules: {
        crm: {
          tasksToStages: {
            stateForTask: async () => ({ id: "state", variant: "current" }),
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    const proof = service as unknown as {
      stageResultFiles: (...args: unknown[]) => Promise<Map<string, string>>;
      isExecutionOutput: () => Promise<boolean>;
    };
    const output = jest
      .spyOn(proof, "isExecutionOutput")
      .mockResolvedValue(true);
    const history = [
      message(file.previewFileId),
      message(file.originalFileId),
      message(randomUUID()),
    ];
    const files = (orderState: unknown) =>
      proof.stageResultFiles(task, stage, orderState, history);
    expect(await files(order)).toEqual(
      new Map([
        [file.previewFileId, "preview"],
        ...(paymentMode === "metered"
          ? [[file.originalFileId, "original"] as [string, string]]
          : []),
      ]),
    );
    expect(
      (await files({ ...order, paid: { id: randomUUID() } })).get(
        file.originalFileId,
      ),
    ).toBe("original");
    expect(await files({ ...order, storeId: randomUUID() })).toEqual(new Map());
    output.mockResolvedValue(false);
    expect(await files(order)).toEqual(new Map());
  },
);

it("reads the previous published PDF only when the execution and message prove the file", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    publicationId: randomUUID(),
  };
  const eventId = randomUUID();
  const decisionExecutionId = randomUUID();
  const executionId = randomUUID();
  const messageId = randomUUID();
  const previousMessageId = randomUUID();
  const fileId = randomUUID();
  const digest = "d".repeat(64);
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const previousText = "The selected audience is independent bookshops.";
  const pdf = new jsPDF();
  pdf.text(previousText, 10, 10);
  const openFile = jest.fn().mockResolvedValue({
    bytes: new Uint8Array(pdf.output("arraybuffer")),
  });
  const executed = {
    taskId: task.id,
    storeId: task.storeId,
    publicationId: task.publicationId,
    stageId: "outline",
    eventId,
    state: "delivered",
    executorId: randomUUID(),
  };
  const findWorkExecution = jest.fn(async ({ id }: { id: string }) =>
    id === decisionExecutionId
      ? executed
      : {
          ...executed,
          result: {
            artifact: {
              originalFileId: fileId,
              publicationId: task.publicationId,
            },
          },
        },
  );
  const inChat = jest.fn().mockResolvedValue([{}]);
  const service = new Service({
    findWorkExecution: (id: string) => findWorkExecution({ id }),
    executionMessages: {
      find: jest
        .fn()
        .mockResolvedValue([{ socialModuleMessageId: previousMessageId }]),
    },
    modules: {
      crm: {
        tasksToStages: {
          stateForTask: async () => ({
            id: randomUUID(),
            variant: "completed",
          }),
        },
      },
      social: { chatsToMessages: { find: inChat } },
      fileStorage: { file: { privateContent: { findById: openFile } } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const work = service as unknown as {
    messages: (threadId: string, ids: string[]) => Promise<object[]>;
    isExecutionOutput: () => Promise<boolean>;
    previousStageContext: (input: {
      task: typeof task;
      channel: typeof channel;
      eventId: string;
      messageId: string;
      decisionExecutionId: string;
      orderMatches: boolean;
    }) => Promise<{ role: string; content: string } | undefined>;
  };
  const attachment = {
    id: fileId,
    digest,
    mimeType: "application/pdf",
    name: "brief.pdf",
  };
  const previous = {
    message: {
      id: previousMessageId,
      variant: "customer-work",
      workReplyKey: executionReplyKeys(executionId)[0],
      description: "The brief is attached.",
      metadata: { customerWorkAttachments: [attachment] },
    },
  };
  jest.spyOn(work, "messages").mockResolvedValue([previous]);
  jest.spyOn(work, "isExecutionOutput").mockResolvedValue(true);
  const input = {
    task,
    channel,
    eventId,
    messageId,
    decisionExecutionId,
    orderMatches: true,
  };
  await expect(work.previousStageContext(input)).resolves.toEqual({
    role: "assistant",
    content: `Previous stage result:\nThe brief is attached.\n\nPDF shared by the previous stage:\n${previousText}`,
  });
  expect(openFile).toHaveBeenCalledWith({
    id: fileId,
    digest,
    mimeType: "application/pdf",
  });

  openFile.mockClear();
  attachment.id = randomUUID();
  await expect(work.previousStageContext(input)).resolves.toEqual({
    role: "assistant",
    content: "Previous stage result:\nThe brief is attached.",
  });
  inChat.mockResolvedValue([]);
  await expect(work.previousStageContext(input)).resolves.toBeUndefined();
  expect(openFile).not.toHaveBeenCalled();
});
