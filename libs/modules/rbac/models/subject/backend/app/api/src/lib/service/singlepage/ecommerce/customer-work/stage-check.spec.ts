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

it("keeps answering customer messages without a completion check in ongoing chat", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    assigneeId: randomUUID(),
    stageId: "dialogue",
    assignmentRevision: 1,
    assigneeKind: "ai",
  };
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    eventId: randomUUID(),
  };
  const stage = { id: task.stageId, ongoingChat: true };
  const service = new Service({
    modules: {
      crm: {
        task: { getWork: async () => ({ task, stage, isServiceOrder: true }) },
        tasksToStages: {
          findByIdEvent: async () => ({
            id: input.eventId,
            taskId: task.id,
            pending: true,
            kind: "customer-message",
            assignmentRevision: task.assignmentRevision,
            detail: { stageId: stage.id, messageId: randomUUID() },
          }),
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  await expect(service.shouldCheckMessageStage(input)).resolves.toBe(false);
  stage.ongoingChat = false;
  await expect(service.shouldCheckMessageStage(input)).resolves.toBe(
    "with-reply",
  );
});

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
  const payment = {
    id: randomUUID(),
    invoiceId: randomUUID(),
    paymentIntentId: randomUUID(),
  };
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
    taskId: task.id,
    assignmentRevision: task.assignmentRevision,
    kind: "customer-work-resumed",
    actorKind: "system",
    createdAt: new Date(),
    pending: true,
    detail: {
      messageId: "payment-notice",
      stageId: stage.id,
      publicationId: task.publicationId,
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
  const history: { eventId: string; stageId: string; status: string }[] = [];
  const transition = async (
    decision: {
      decision: string;
      stageId: string;
      destinationStageId?: string;
    },
    eventId: string,
  ) => {
    if (decision.decision !== "advance" || decision.stageId !== task.stageId)
      return { task, applied: false };
    const destination = decision.destinationStageId;
    const updated = destination
      ? { ...task, stageId: destination, status: "active" }
      : { ...task, status: "closed", outcome: "completed" };
    history.push({ eventId, stageId: updated.stageId, status: updated.status });
    return { task: updated, applied: true };
  };
  const stageLinks: unknown[] = [];
  const queuedEntries: unknown[] = [];
  const service = new Service({
    ecommerceModuleOrderAssertAccess: jest.fn(),
    executionStages: {
      link: async (link: object) => stageLinks.push(link),
      create: async ({ data }: { data: object }) => queuedEntries.push(data),
    },
    module: {
      subjectsToEcommerceModuleStores: {
        get findWithCustomers() {
          return this.find;
        },
        find: async () => [{ variant: "crm-agent" }],
      },
      subjectsToSocialModuleProfiles: { find: async () => [] },
    },
    workspaceRead: {
      workConversationHistory: async () => [
        {
          profileId: null,
          linkedAt: event.createdAt,
          message: {
            id: event.detail.messageId,
            variant: "customer-work",
            description: "Payment received",
            workReplyKey: `order-payment:${payment.id}`,
            metadata: {
              orderPayment: {
                eventId: payment.id,
                orderId: task.orderId,
                invoiceId: payment.invoiceId,
                paymentIntentId: payment.paymentIntentId,
                amount: "100",
                currency: "USD",
              },
            },
          },
        },
      ],
    },
    modules: {
      crm: {
        task: {
          openingSubjectId: async () => task.customerId,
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
      social: {
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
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
  jest.spyOn(service, "queueStageEntry").mockResolvedValue(undefined);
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
    { ...order, orderId: randomUUID() },
  ]) {
    findByOrder.mockResolvedValue(unverified);
    expect(await service.shouldCheckMessageStage(input)).toBe(false);
    const unpaidDecision = await service.stageCheckContext(input);
    expect(JSON.parse(unpaidDecision.messages[0].content)).toMatchObject({
      verifiedState: { paid: false },
    });
    await expect(
      service.completeStageCheck(input, randomUUID(), decision),
    ).resolves.toBe(false);
  }
  expect(history).toEqual([]);
  findByOrder.mockResolvedValue(order);
  const paidDecision = await service.stageCheckContext(input);
  expect(JSON.parse(paidDecision.messages[0].content)).toMatchObject({
    verifiedState: { paid: true },
    catalog: expect.stringContaining(
      '"product":"Desk lamp","variant":"Bronze","quantity":2',
    ),
  });
  expect(JSON.parse(paidDecision.messages[1].content)).toMatchObject({
    messageId: event.detail.messageId,
    text: "Payment received",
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
  expect(history).toEqual([]);
  expect(stageLinks).toEqual([]);
  expect(queuedEntries).toEqual([]);
  const decisionId = randomUUID();
  await expect(
    service.completeStageCheck(input, decisionId, decision),
  ).resolves.toBe(true);
  expect(history).toEqual([
    { eventId: event.id, stageId: next.id, status: "active" },
  ]);
  expect(stageLinks).toEqual([
    { executionId: decisionId, crmModuleTaskStageId: "entered" },
  ]);
  expect(queuedEntries).toEqual([
    {
      executionId: decisionId,
      crmModuleTaskStageId: "entered",
      appliedRevision: 9,
      variant: "queued-stage-entry",
    },
  ]);

  // When payment is the final stage, the same verified event closes the task.
  stages.pop();
  const finalCheck = await service.stageCheckContext(input);
  expect(finalCheck.decision.choices.map(({ value }) => value)).toEqual([
    "stay",
    "complete",
  ]);
  await expect(
    service.completeStageCheck(input, randomUUID(), {
      ...decision,
      outcome: "complete",
    }),
  ).resolves.toBe(true);
  expect(history).toEqual([
    { eventId: event.id, stageId: next.id, status: "active" },
    { eventId: event.id, stageId: stage.id, status: "closed" },
  ]);
  expect(queuedEntries).toHaveLength(1);
});

it("discards a production decision if the next stage changed during the call", async () => {
  const stage = { id: "concept", output: "chat" };
  const first = { id: "first", name: "Production", output: "image" };
  const second = { ...first, id: "second" };
  const task = {
    id: randomUUID(),
    orderId: randomUUID(),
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
  let savedTask = task;
  const transitions: unknown[] = [];
  const stageLinks: unknown[] = [];
  const stageVisits = { first: randomUUID(), second: randomUUID() };
  const publishedAt = new Date();
  const service = new Service({
    messageDelivery: {
      scope: async () => ({
        task: savedTask,
        publishedAt,
        authors: ["buyer-profile"],
        profiles: new Map([[task.customerId, ["buyer-profile"]]]),
        message: {
          id: messageId,
          variant: "customer-work",
          description: "Proceed with production",
          createdAt: publishedAt,
        },
      }),
    },
    workspaceRead: { activeAtPublication: async () => true },
    executionStages: {
      link: async (link: object) => stageLinks.push(link),
    },
    modules: {
      crm: {
        task: {
          withTask: (_input: unknown, run: (current: object) => unknown) =>
            run(savedTask),
          assignmentForWork: async () => savedTask,
          getFunnel,
          getWork: async () => ({
            task: savedTask,
            stage,
            isServiceOrder: true,
            stageStates: { first: "pending", second: "pending" },
          }),
          applyStageDecision: async (
            { destinationStageId }: { destinationStageId: string },
            eventId?: string,
            acceptedMessageId?: string,
          ) => {
            savedTask = { ...savedTask, stageId: destinationStageId };
            transitions.push({
              destinationStageId,
              eventId,
              acceptedMessageId,
            });
            return { applied: true, task: savedTask };
          },
        },
        tasksToStages: {
          stateForTask: async (
            _taskId: string,
            stageId: keyof typeof stageVisits,
          ) => ({
            id: stageVisits[stageId],
            revision: 2,
          }),
        },
      },
      social: {
        action: { findById: async () => null },
        threadsToCrmModuleTasks: {
          channels: async () => [{ chatId: "chat", threadId: "thread" }],
          find: async () => [{ crmModuleTaskId: task.id }],
        },
        chat: { findById: async () => ({ id: "chat" }) },
        thread: { findById: async () => ({ id: "thread" }) },
      },
      ecommerce: {
        order: {
          work: {
            findByOrder: async () => ({
              kind: "individual-service",
              taskId: task.id,
              storeId: task.storeId,
              customerId: task.customerId,
            }),
          },
        },
      },
      billing: { currency: { find: async () => [{ id: "usd" }] } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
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
    expect(savedTask.stageId).toBe(stage.id);
    expect(transitions).toEqual([]);
    expect(stageLinks).toEqual([]);
  }
  getFunnel.mockResolvedValue({
    revision: initialRevision,
    definition: { stages: [stage, first, second] },
  });
  const decisionId = randomUUID();
  await expect(
    service.completeStageCheck(input, decisionId, selected),
  ).resolves.toBe(true);
  expect(savedTask.stageId).toBe(first.id);
  expect(transitions).toEqual([
    {
      destinationStageId: first.id,
      eventId: undefined,
      acceptedMessageId: messageId,
    },
  ]);
  expect(stageLinks).toEqual([
    {
      executionId: decisionId,
      crmModuleTaskStageId: stageVisits.first,
      appliedRevision: 2,
    },
  ]);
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
    let current = task;
    const apply = async (
      { destinationStageId }: { destinationStageId: string },
      eventId: string,
    ) => {
      if (eventId !== event.id) return { task: current, applied: false };
      current = {
        ...current,
        stageId: destinationStageId,
        revision: current.revision + 1,
      };
      return { task: current, applied: true };
    };
    const profile = { id: randomUUID(), variant: "artificial-intelligence" };
    const buyer = { id: randomUUID(), variant: "default" };
    const opener = { id: randomUUID(), variant: "default" };
    const openingSubjectId = randomUUID();
    const subjectProfiles = {
      [task.assigneeId]: [
        {
          subjectId: task.assigneeId,
          socialModuleProfileId: profile.id,
          variant: "default",
        },
      ],
      [task.customerId]: [
        {
          subjectId: task.customerId,
          socialModuleProfileId: buyer.id,
          variant: "default",
        },
      ],
      [openingSubjectId]: [
        {
          subjectId: openingSubjectId,
          socialModuleProfileId: opener.id,
          variant: "default",
        },
      ],
    };
    let authorId = openingSubjectId;
    const channel = { chatId: "original-chat", threadId: "original-thread" };
    const approval = {
      id: event.detail.messageId,
      variant: "customer-work",
      description: "Approved",
    };
    const file = { id: randomUUID(), previewFileId: randomUUID() };
    const previewExecutionId = randomUUID();
    const preview = {
      id: randomUUID(),
      variant: "customer-work",
      workReplyKey: "attempt:" + previewExecutionId,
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
    const approvalProfileId = () =>
      subjectProfiles[authorId][0].socialModuleProfileId;
    const readBy: { profileId: string; messageId: string }[] = [];
    const links: object[] = [];
    const invoices: object[] = [];
    const work: { taskId: string; stageId: string; eventId: string }[] = [];
    const markRead = async (item: (typeof readBy)[number]) => {
      readBy.push(item);
    };
    const link = async (record: object) => {
      links.push(record);
    };
    const requestFixedResultPayment = async (request: object) => {
      invoices.push(request);
    };
    const findByOrder = jest.fn().mockResolvedValue(order);
    const queueEntry = async (saved: typeof task, eventId: string) => {
      work.push({ taskId: saved.id, stageId: saved.stageId, eventId });
    };
    const funnelRevision = 1;
    const service = new Service({
      executionStages: {
        link,
        find: async () => [
          {
            executionId: previewExecutionId,
            crmModuleTaskStageId: "current-stage-state",
            variant: "origin-stage",
          },
        ],
      },
      executionMessages: {
        find: async () => [
          {
            executionId: previewExecutionId,
            socialModuleMessageId: preview.id,
            variant: "output",
          },
        ],
      },
      workParticipants: {
        find: async () => [
          {
            executionId: previewExecutionId,
            subjectId: task.assigneeId,
            variant: "executor",
            origin: true,
          },
        ],
      },
      module: {
        subjectsToEcommerceModuleStores: {
          findWithCustomers: async () => [
            {
              subjectId: task.assigneeId,
              ecommerceModuleStoreId: task.storeId,
              variant: "crm-agent",
            },
          ],
        },
        subjectsToSocialModuleProfiles: {
          find: async ({
            params,
          }: {
            params: { filters: { and: { column: string; value: string }[] } };
          }) => {
            const [filter] = params.filters.and;
            const subjectId =
              filter.column === "subjectId" ? filter.value : authorId;
            return subjectProfiles[subjectId] ?? [];
          },
        },
      },
      workspaceRead: {
        workConversationHistory: async () => [
          { message: preview, profileId: profile.id },
          { message: approval, profileId: approvalProfileId() },
        ],
      },
      modules: {
        ecommerce: {
          order: { work: { findByOrder, requestFixedResultPayment } },
        },
        billing: {
          currency: {
            find: async () =>
              outcome === "advance_reply" ? [] : [{ id: randomUUID() }],
          },
        },
        social: {
          threadsToCrmModuleTasks: {
            channels: async () => [channel],
            find: async () => [{ crmModuleTaskId: task.id }],
          },
          chat: { findById: async () => ({ id: channel.chatId }) },
          thread: { findById: async () => ({ id: channel.threadId }) },
          message: { findById: async () => approval },
          profile: {
            findById: async ({ id }: { id: string }) =>
              [profile, buyer, opener].find((item) => item.id === id),
          },
          threadsToMessages: { find: async () => [{ messageId: approval.id }] },
          profilesToChats: { find: async () => [{ profileId: profile.id }] },
          profilesToMessages: {
            markRead,
            find: async () => [{ profileId: approvalProfileId() }],
          },
        },
        crm: {
          task: {
            withTask: (
              _scope: unknown,
              run: (value: typeof task) => Promise<unknown>,
            ) => run(current),
            assignmentForWork: async () => current,
            openingSubjectId: async () => openingSubjectId,
            getWork: async () => ({
              task,
              stage,
              isServiceOrder: true,
              stageStates: { [next.id]: "pending" },
            }),
            getFunnel: async () => ({
              revision: funnelRevision,
              definition: { stages: [stage, next] },
            }),
            applyStageDecision: apply,
            queueStageEntry: queueEntry,
          },
          tasksToStages: {
            findByIdEvent: async () => event,
            stateForTask: async (_taskId: string, stageId: string) => ({
              id:
                stageId === stage.id
                  ? "current-stage-state"
                  : "next-stage-state",
              revision: 4,
              variant: "current",
            }),
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    const input = {
      taskId: task.id,
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      eventId: event.id,
      assignmentRevision: 1,
    };
    const resultId = randomUUID();
    const decision = {
      stageId: stage.id,
      publicationId: null,
      outcome,
      configurationDigest: stageDecisionRequestDigest(
        funnelRevision,
        stage.id,
        next.id,
      ),
    };
    if (outcome === "advance_reply") {
      await expect(
        service.completeStageCheck(input, resultId, decision),
      ).resolves.toBe(false);
      authorId = task.customerId;
      for (const invalid of [
        { ...order, customerId: randomUUID() },
        {
          ...order,
          files: [file, { id: randomUUID(), previewFileId: randomUUID() }],
        },
        { ...order, files: [{ ...file, invalidatedByCartEdit: true }] },
      ]) {
        findByOrder.mockResolvedValue(invalid);
        await expect(
          service.completeStageCheck(input, resultId, decision),
        ).resolves.toBe(false);
      }
      findByOrder.mockResolvedValue(order);
    }
    expect(current).toEqual(task);
    expect({ readBy, links, invoices, work }).toEqual({
      readBy: [],
      links: [],
      invoices: [],
      work: [],
    });
    await expect(
      service.completeStageCheck(input, resultId, decision),
    ).resolves.toBe(true);
    await expect(
      service.completeStageCheck(input, resultId, decision),
    ).resolves.toBe("stale");
    expect(current).toMatchObject({ stageId: next.id, revision: 4 });
    expect(links).toEqual([
      {
        executionId: resultId,
        crmModuleTaskStageId: "next-stage-state",
        ...(outcome === "advance_result" && { appliedRevision: 4 }),
      },
    ]);
    expect(invoices).toEqual(
      outcome === "advance_reply"
        ? [
            {
              orderId: task.orderId,
              customerId: task.customerId,
              storeId: task.storeId,
              taskId: task.id,
              fileId: file.id,
            },
          ]
        : [],
    );
    expect(readBy).toEqual(
      outcome === "advance_result"
        ? []
        : [{ profileId: profile.id, messageId: event.detail.messageId }],
    );
    expect(work).toEqual(
      outcome === "advance_result" || outcome === "advance_reply"
        ? []
        : [{ taskId: task.id, stageId: next.id, eventId: event.id }],
    );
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
      assigneeKind: "ai",
      assignmentRevision: 1,
      publicationId: null,
      stageId: "draft",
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
    const executionId = randomUUID();
    const stageStateId = randomUUID();
    const profileId = randomUUID();
    const message = (fileId: string) => ({
      profileId,
      message: {
        id: randomUUID(),
        variant: "customer-work",
        workReplyKey: executionReplyKeys(executionId)[0],
        metadata: {
          orderResultFileId: fileId,
          customerWorkAttachments: [
            {
              id: fileId,
              name: "report.pdf",
              mimeType: "application/pdf",
              digest: "a".repeat(64),
            },
          ],
        },
      },
    });
    const preview = message(file.previewFileId);
    const original = message(file.originalFileId);
    const unrelated = message(randomUUID());
    const history = [preview, original, unrelated];
    const event = {
      id: randomUUID(),
      taskId: task.id,
      kind: "stage-check",
      pending: true,
      assignmentRevision: task.assignmentRevision,
      detail: {
        messageId: unrelated.message.id,
        stageId: stage.id,
        publicationId: task.publicationId,
      },
    };
    const findByOrder = jest.fn().mockResolvedValue(order);
    const outputLinks = history.map(({ message }) => ({
      executionId,
      socialModuleMessageId: message.id,
      variant: "output",
    }));
    const originLink = {
      executionId,
      crmModuleTaskStageId: stageStateId,
      variant: "origin-stage",
    };
    const origins = jest.fn().mockResolvedValue([originLink]);
    const executors = jest.fn().mockResolvedValue([
      {
        executionId,
        subjectId: task.assigneeId,
        variant: "executor",
        origin: true,
      },
    ]);
    const service = new Service({
      ecommerceModuleOrderAssertAccess: jest.fn(),
      executionMessages: {
        find: async ({
          params,
        }: {
          params: { filters: { and: { column: string; value: string }[] } };
        }) => {
          const messageId = params.filters.and.find(
            ({ column }) => column === "socialModuleMessageId",
          )?.value;
          return outputLinks.filter(
            (link) => link.socialModuleMessageId === messageId,
          );
        },
      },
      executionStages: { find: origins },
      workParticipants: { find: executors },
      module: {
        subjectsToEcommerceModuleStores: {
          get findWithCustomers() {
            return this.find;
          },
          find: async () => [{ variant: "crm-agent" }],
        },
        subjectsToSocialModuleProfiles: { find: async () => [] },
      },
      workspaceRead: { workConversationHistory: async () => history },
      modules: {
        ecommerce: {
          order: { work: { findByOrder } },
          storesToOrders: { find: async () => [] },
        },
        social: {
          threadsToCrmModuleTasks: {
            channels: async () => [{ chatId: "chat", threadId: "thread" }],
          },
        },
        crm: {
          task: {
            openingSubjectId: async () => task.customerId,
            getWork: async () => ({
              task,
              stage,
              isServiceOrder: true,
              stageStates: {},
            }),
            getFunnel: async () => ({
              revision: 1,
              definition: { stages: [stage] },
            }),
          },
          tasksToStages: {
            findByIdEvent: async () => event,
            stateForTask: async () => ({
              id: stageStateId,
              variant: "current",
            }),
          },
        },
      },
    } as unknown as ConstructorParameters<typeof Service>[0]);
    jest
      .spyOn(service, "workFunding")
      .mockResolvedValue({ payer: "store-owner", currencyId: randomUUID() });
    const input = {
      taskId: task.id,
      storeId: task.storeId,
      assigneeId: task.assigneeId,
      assignmentRevision: task.assignmentRevision,
      eventId: event.id,
      purpose: "stage-check" as const,
    };
    const deliveredFiles = async () => {
      const { messages } = await service.stageCheckContext(input);
      const transcript = messages
        .slice(1)
        .map(({ content }) => JSON.parse(content));
      return {
        previews: transcript
          .filter(({ resultPreview }) => resultPreview)
          .map(({ messageId }) => messageId),
        originals: transcript
          .filter(({ originalAttached }) => originalAttached)
          .map(({ messageId }) => messageId),
      };
    };
    expect(await deliveredFiles()).toEqual({
      previews: [preview.message.id],
      originals: paymentMode === "metered" ? [original.message.id] : [],
    });
    findByOrder.mockResolvedValue({ ...order, paid: { id: randomUUID() } });
    expect(await deliveredFiles()).toEqual({
      previews: [preview.message.id],
      originals: [original.message.id],
    });
    for (const foreignOrder of [
      { ...order, storeId: randomUUID() },
      { ...order, orderId: randomUUID() },
    ]) {
      findByOrder.mockResolvedValue(foreignOrder);
      expect(await deliveredFiles()).toEqual({ previews: [], originals: [] });
    }
    findByOrder.mockResolvedValue(order);
    origins.mockResolvedValue([]);
    expect(await deliveredFiles()).toEqual({ previews: [], originals: [] });
    origins.mockResolvedValue([originLink]);
    executors.mockResolvedValue([]);
    expect(await deliveredFiles()).toEqual({ previews: [], originals: [] });
  },
);

it("reads the previous published PDF only when the execution and message prove the file", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    publicationId: randomUUID(),
    orderId: randomUUID(),
    customerId: randomUUID(),
    assigneeId: randomUUID(),
    assigneeKind: "ai",
    assignmentRevision: 2,
    stageId: "review",
  };
  const eventId = randomUUID();
  const decisionExecutionId = randomUUID();
  const executionId = randomUUID();
  const messageId = randomUUID();
  const previousMessageId = randomUUID();
  const previousStageStateId = randomUUID();
  const stageStateId = randomUUID();
  const buyerProfileId = randomUUID();
  const agentProfileId = randomUUID();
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
  const attachment = {
    id: fileId,
    digest,
    mimeType: "application/pdf",
    name: "brief.pdf",
  };
  const previous = {
    id: previousMessageId,
    variant: "customer-work",
    workReplyKey: executionReplyKeys(executionId)[0],
    description: "The brief is attached.",
    metadata: { customerWorkAttachments: [attachment] },
  };
  const event = {
    id: eventId,
    taskId: task.id,
    kind: "customer-message",
    pending: true,
    assignmentRevision: task.assignmentRevision,
    detail: { messageId },
    createdAt: new Date(),
  };
  const stageEntry = { stageStateId, stageRevision: 3, messageId };
  const originLink = {
    executionId,
    crmModuleTaskStageId: previousStageStateId,
    variant: "origin-stage",
  };
  const origin = jest.fn().mockResolvedValue([originLink]);
  const inChat = jest
    .fn()
    .mockResolvedValue([
      { chatId: channel.chatId, messageId: previousMessageId },
    ]);
  const executionMessageLinks = [
    {
      executionId: decisionExecutionId,
      variant: "input",
      socialModuleMessageId: previousMessageId,
    },
    {
      executionId,
      variant: "output",
      socialModuleMessageId: previousMessageId,
    },
    { executionId, variant: "input", socialModuleMessageId: messageId },
  ];
  interface IFind {
    params: { filters: { and: { column: string; value: string }[] } };
  }
  const service = new Service({
    findWorkExecution: async (id: string) =>
      id === decisionExecutionId
        ? executed
        : id === executionId
          ? {
              ...executed,
              result: {
                artifact: {
                  originalFileId: fileId,
                  publicationId: task.publicationId,
                },
              },
            }
          : undefined,
    executionMessages: {
      find: async ({ params }: IFind) => {
        const id = params.filters.and.find(
          ({ column }) => column === "executionId",
        )?.value;
        const variant = params.filters.and.find(
          ({ column }) => column === "variant",
        )?.value;
        return executionMessageLinks.filter(
          (link) => link.executionId === id && link.variant === variant,
        );
      },
    },
    executionStages: {
      find: origin,
      pendingStageEntries: async () => [
        {
          ...stageEntry,
          decisionExecutionId,
          assigneeId: task.assigneeId,
          assignmentRevision: task.assignmentRevision,
        },
      ],
    },
    workParticipants: {
      find: async () => [
        {
          executionId,
          subjectId: executed.executorId,
          variant: "executor",
          origin: true,
        },
      ],
    },
    authenticationMe: async () => ({ authenticated: false }),
    ecommerceModuleOrderAssertAccess: jest.fn(),
    module: {
      subjectsToEcommerceModuleStores: {
        get findWithCustomers() {
          return this.find;
        },
        find: async () => [{ variant: "crm-agent" }],
      },
      subjectsToSocialModuleProfiles: {
        find: async ({ params }: IFind) =>
          params.filters.and.some(
            ({ column, value }) =>
              column === "subjectId" && value === task.assigneeId,
          )
            ? [{ variant: "default", socialModuleProfileId: agentProfileId }]
            : [{ variant: "default", socialModuleProfileId: buyerProfileId }],
      },
    },
    workspaceRead: {
      workConversationHistory: async () => [
        {
          profileId: buyerProfileId,
          linkedAt: event.createdAt,
          message: {
            id: messageId,
            variant: "customer-work",
            description: "Prepare the review.",
          },
        },
      ],
    },
    modules: {
      crm: {
        task: {
          getWork: async () => ({
            task,
            stage: { id: task.stageId, output: "text" },
          }),
          openingSubjectId: async () => task.customerId,
        },
        tasksToStages: {
          findByIdEvent: async () => event,
          stateForTask: async () => ({
            id: previousStageStateId,
            variant: "completed",
          }),
        },
      },
      ecommerce: {
        order: {
          work: {
            findByOrder: async () => ({
              orderId: task.orderId,
              taskId: task.id,
              customerId: task.customerId,
              storeId: task.storeId,
              files: [],
            }),
          },
        },
        storesToOrders: { find: async () => [] },
      },
      billing: { currency: { find: async () => [{ id: randomUUID() }] } },
      social: {
        threadsToCrmModuleTasks: { channels: async () => [channel] },
        chatsToMessages: { find: inChat },
        threadsToMessages: {
          find: async () => [
            {
              threadId: channel.threadId,
              messageId: previousMessageId,
              createdAt: event.createdAt,
            },
          ],
        },
        message: {
          findById: async ({ id }: { id: string }) =>
            id === previousMessageId ? previous : undefined,
        },
        profilesToMessages: {
          find: async () => [{ profileId: agentProfileId }],
        },
        profilesToChats: {
          find: async () => [
            { profileId: agentProfileId },
            { profileId: buyerProfileId },
          ],
        },
        profile: {
          findById: async () => ({
            id: agentProfileId,
            variant: "artificial-intelligence",
          }),
        },
        chat: {
          findById: async () => ({
            id: channel.chatId,
            variant: "customer-work",
          }),
        },
        profilesToKnowledgeModuleSources: { findWithScopes: async () => [] },
      },
      fileStorage: { file: { privateContent: { findById: openFile } } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    eventId,
    stageEntry,
  };
  const assistantMessages = async () =>
    (await service.contextForRun(input)).messages.filter(
      ({ role }) => role === "assistant",
    );
  expect(await assistantMessages()).toEqual([
    {
      role: "assistant",
      content: `Previous stage result:\nThe brief is attached.\n\nPDF shared by the previous stage:\n${previousText}`,
    },
  ]);
  expect(openFile).toHaveBeenCalledWith({
    id: fileId,
    digest,
    mimeType: "application/pdf",
  });

  openFile.mockClear();
  origin.mockResolvedValue([]);
  expect(await assistantMessages()).toEqual([]);
  origin.mockResolvedValue([originLink]);
  attachment.id = randomUUID();
  expect(await assistantMessages()).toEqual([
    {
      role: "assistant",
      content: "Previous stage result:\nThe brief is attached.",
    },
  ]);
  attachment.id = fileId;
  inChat.mockResolvedValue([]);
  expect(await assistantMessages()).toEqual([]);
  expect(openFile).not.toHaveBeenCalled();
});
