import { Service as EcommerceOrderWork } from "@sps/ecommerce/models/order/backend/app/api/src/lib/service/singlepage/work";
import { randomUUID } from "node:crypto";
import { jsPDF } from "jspdf";
import { executionReplyKeys } from "@sps/rbac/models/subject/sdk/model";
import {
  funnelDefinitionSchema,
  linearFunnelDefinition,
} from "@sps/crm/models/funnel/sdk/model";
import { Service } from ".";

it("checks the actual order, message and paid file before reporting original delivery and progressing a converted stage", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    customerId: randomUUID(),
    orderId: randomUUID(),
    assigneeId: randomUUID(),
    revision: 8,
  };
  const original = randomUUID();
  const preview = randomUUID();
  const file = randomUUID();
  const funding = {
    payer: "customer" as const,
    currencyId: randomUUID(),
    multiplier: "0",
    maxTaskAmount: "0",
    maxRunAmount: "0",
  };
  const definition = linearFunnelDefinition(
    funnelDefinitionSchema.parse({
      progression: "linear",
      initialStageId: "send",
      stages: [
        { id: "send", name: "Файл", behavior: "order-file-delivery" },
        { id: "next", name: "Отзыв" },
      ],
    }),
  );
  const [stage, next] = definition.stages;
  const event = {
    id: randomUUID(),
    pending: true,
    kind: "stage-check",
    detail: { messageId: "sent" },
  };
  const input: Parameters<Service["stageCheckContext"]>[0] = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: 3,
    eventId: event.id,
    purpose: "stage-check",
  };
  const order = {
    kind: "individual-service",
    orderId: task.orderId,
    storeId: task.storeId,
    taskId: task.id,
    customerId: task.customerId,
    resultFileId: original,
    deliveredAt: "2026-11-25T12:00:00Z",
    acceptedFileId: file,
    paid: { fileId: file },
    files: [{ id: file, originalFileId: original }],
  };
  const findByOrder = jest.fn().mockResolvedValue(order);
  const transition = jest.fn().mockResolvedValue({
    applied: true,
    task: { ...task, stageId: next.id, status: "active" },
  });
  const link = jest.fn();
  const service = new Service({
    executionStages: { link },
    modules: {
      crm: {
        task: {
          getWork: jest
            .fn()
            .mockResolvedValue({ task, stage, funding, progression: "linear" }),
          withTask: (_: unknown, run: () => Promise<void>) => run(),
          applyStageDecision: transition,
          getFunnel: jest.fn().mockResolvedValue({ definition }),
        },
        tasksToStages: {
          stateForTask: jest.fn().mockResolvedValue({ id: "entered-state" }),
          find: jest.fn().mockResolvedValue([]),
        },
      },
      social: {
        threadsToMessages: {
          find: jest.fn().mockResolvedValue([{ createdAt: new Date() }]),
        },
      },
      ecommerce: {
        order: {
          work: { tariff: EcommerceOrderWork.prototype.tariff, findByOrder },
        },
      },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const history = [
    {
      profileId: "buyer",
      message: {
        id: "claim",
        description: "Я уже получил оригинал.",
        workReplyKey: "unverified",
        metadata: { orderResultFileId: original },
      },
    },
    {
      profileId: "worker",
      message: {
        id: "proof",
        description: "Предпросмотр",
        workReplyKey: "attempt-1",
        metadata: { orderResultFileId: preview },
      },
    },
    {
      profileId: "worker",
      message: {
        id: "sent",
        description: "Ваш файл готов.",
        workReplyKey: "attempt-2",
        metadata: { orderResultFileId: original },
      },
    },
  ];
  const internals = service as unknown as {
    requireInputEvent: () => Promise<typeof event>;
    storeWorker: () => Promise<boolean>;
    customerProfiles: () => Promise<Set<string>>;
    replyChannel: () => Promise<{ threadId: string }>;
    messages: () => Promise<typeof history>;
  };
  jest.spyOn(internals, "requireInputEvent").mockResolvedValue(event);
  jest.spyOn(internals, "storeWorker").mockResolvedValue(true);
  jest
    .spyOn(internals, "replyChannel")
    .mockResolvedValue({ threadId: "thread" });
  jest
    .spyOn(internals, "customerProfiles")
    .mockResolvedValue(new Set(["buyer"]));
  jest.spyOn(internals, "messages").mockResolvedValue(history);
  const assign = jest
    .spyOn(service, "assignStageEmployee")
    .mockImplementation(async (task) => task);
  async function observations() {
    const { messages } = await service.stageCheckContext(input);
    return JSON.parse(messages[1].content) as {
      speaker: string;
      paidOriginalAttached: boolean;
      resultPreview: boolean;
    }[];
  }

  findByOrder.mockResolvedValue({ ...order, paid: null });
  expect((await observations()).some((turn) => turn.paidOriginalAttached)).toBe(
    false,
  );
  findByOrder.mockResolvedValue({ ...order, taskId: randomUUID() });
  expect((await observations()).some((turn) => turn.paidOriginalAttached)).toBe(
    false,
  );
  findByOrder.mockResolvedValue({ ...order, deliveredAt: null });
  expect((await observations()).some((turn) => turn.paidOriginalAttached)).toBe(
    false,
  );
  findByOrder.mockResolvedValue(order);
  expect(await observations()).toMatchObject([
    { speaker: "customer", paidOriginalAttached: false, resultPreview: false },
    { speaker: "employee", paidOriginalAttached: false, resultPreview: true },
    { speaker: "employee", paidOriginalAttached: true, resultPreview: false },
  ]);
  for (const unrelated of [
    { ...order, kind: "physical-order" },
    { ...order, storeId: randomUUID() },
  ]) {
    findByOrder.mockResolvedValue(unrelated);
    const { messages } = await service.stageCheckContext(input);
    expect(messages[0].content).not.toContain("paidOriginalAttached");
    expect(messages[1].content).not.toContain("paidOriginalAttached");
  }
  findByOrder.mockResolvedValue(order);
  const verdictId = randomUUID();
  await service.completeStageCheck(input, verdictId);
  expect(transition).toHaveBeenCalledWith(
    expect.objectContaining({
      taskId: task.id,
      decision: "advance",
      stageId: stage.id,
      expectedRevision: 8,
      assigneeId: task.assigneeId,
    }),
  );
  expect(link).toHaveBeenCalledWith({
    executionId: verdictId,
    crmModuleTaskStageId: "entered-state",
  });
  expect(assign).toHaveBeenCalledWith(
    expect.objectContaining({ stageId: "next" }),
    next,
  );
});

it("uses only the file shared by the assigned agent in the current formula stage", async () => {
  const task = {
    id: randomUUID(),
    storeId: randomUUID(),
    customerId: randomUUID(),
    orderId: randomUUID(),
    assigneeId: randomUUID(),
    assignmentRevision: 3,
    stageId: "prepare",
    publicationId: randomUUID(),
    revision: 10,
  };
  const channel = { chatId: randomUUID(), threadId: randomUUID() };
  const source = {
    id: randomUUID(),
    taskId: task.id,
    assignmentRevision: 3,
    stageId: task.stageId,
    revision: 8,
    kind: "customer-message",
    detail: { assigneeId: task.assigneeId, stageId: task.stageId },
  };
  const stage = {
    id: task.stageId,
    output: "pdf",
    evidenceInstruction: "The agent shared the PDF in chat.",
    workFunding: { orderFormula: true },
    actions: [{ actors: ["ai"], evidence: ["model-result"] }],
  };
  const messageId = randomUUID();
  const attachment = {
    id: randomUUID(),
    name: "brief.pdf",
    mimeType: "application/pdf",
    digest: "a".repeat(64),
  };
  const metadata = {
    customerWorkSharedDocument: true,
    customerWorkReplyEvent: {
      id: source.id,
      revision: source.revision,
      taskId: task.id,
    },
    customerWorkAttachments: [attachment],
  };
  const replyKey = `attempt:${randomUUID()}`;
  const entry = {
    profileId: "assigned-agent",
    message: {
      id: messageId,
      variant: "customer-work",
      description: "Your brief.",
      workReplyKey: replyKey,
      metadata,
    },
  };
  const event = {
    id: randomUUID(),
    assignmentRevision: 3,
    revision: 9,
    pending: true,
    kind: "stage-check",
    detail: { messageId },
  };
  const order = {
    kind: "individual-service",
    paymentMode: "metered",
    workTariff: { currencyId: "wallet", reserveUsd: "2" },
    orderId: task.orderId,
    storeId: task.storeId,
    customerId: task.customerId,
    taskId: task.id,
    files: [],
    sharedDocument: {
      ...channel,
      stageId: stage.id,
      publicationId: task.publicationId,
      assignmentRevision: task.assignmentRevision,
      fileId: attachment.id,
      mimeType: attachment.mimeType,
      digest: attachment.digest,
      messageId,
      profileId: entry.profileId,
      replyKey,
      eventId: source.id,
      eventRevision: source.revision,
    },
  };
  const readFile = jest.fn().mockResolvedValue(attachment);
  const transition = jest
    .fn()
    .mockResolvedValue({ task: { status: "closed" }, applied: true });
  const output = jest.fn().mockResolvedValue([{ id: "output" }]);
  const origin = jest.fn().mockResolvedValue([{ id: "origin" }]);
  const executor = jest.fn().mockResolvedValue([{ id: "executor" }]);
  const service = new Service({
    executionMessages: { find: output },
    executionStages: { find: origin },
    workParticipants: { find: executor },
    authenticationMe: async () => ({ authenticated: true }),
    modules: {
      crm: {
        task: {
          getWork: async () => ({
            task,
            stage,
            progression: "linear",
            funding: {
              payer: "customer",
              currencyId: "wallet",
              orderFormula: true,
            },
          }),
          withTask: (_: unknown, run: () => Promise<void>) => run(),
          applyStageDecision: transition,
        },
        tasksToStages: {
          byOperation: async () => null,
          find: async () => [],
          findById: async () => source,
          stateForTask: async () => ({ id: "work-state", variant: "current" }),
        },
      },
      ecommerce: {
        order: {
          work: {
            tariff: EcommerceOrderWork.prototype.tariff,
            findByOrder: async () => order,
          },
        },
      },
      social: {
        threadsToMessages: { find: async () => [{ createdAt: new Date() }] },
        chatsToMessages: { find: async () => [{}] },
      },
      fileStorage: { file: { privateContent: { findById: readFile } } },
    },
  } as unknown as ConstructorParameters<typeof Service>[0]);
  const internals = service as unknown as {
    price: () => Promise<{ key: string; rates: unknown[] }>;
    spendingApproval: () => Promise<{ approvedMaximum: string }>;
    requireInputEvent: () => Promise<typeof event>;
    storeWorker: () => Promise<boolean>;
    customerProfiles: () => Promise<Set<string>>;
    replyChannel: () => Promise<typeof channel>;
    messages: () => Promise<(typeof entry)[]>;
  };
  jest
    .spyOn(internals, "price")
    .mockResolvedValue({ key: "agreed", rates: [] });
  jest
    .spyOn(internals, "spendingApproval")
    .mockResolvedValue({ approvedMaximum: "10" });
  jest.spyOn(internals, "requireInputEvent").mockResolvedValue(event);
  jest.spyOn(internals, "storeWorker").mockResolvedValue(true);
  jest.spyOn(internals, "replyChannel").mockResolvedValue(channel);
  jest
    .spyOn(internals, "customerProfiles")
    .mockResolvedValue(new Set(["buyer"]));
  const messages = jest.spyOn(internals, "messages").mockResolvedValue([entry]);
  const input = {
    taskId: task.id,
    storeId: task.storeId,
    assigneeId: task.assigneeId,
    assignmentRevision: task.assignmentRevision,
    eventId: event.id,
    purpose: "stage-check" as const,
  };
  const evidence = async () =>
    (await service.stageCheckContext(input)).messages[1].content;
  expect(await evidence()).toContain('"sharedDocumentAttached":true');
  messages.mockResolvedValue([{ ...entry, profileId: "buyer" }]);
  expect(await evidence()).toContain('"sharedDocumentAttached":false');
  await service.completeStageCheck(input, randomUUID());
  messages.mockResolvedValue([entry]);
  readFile.mockResolvedValueOnce(null);
  await service.completeStageCheck(input, randomUUID());
  expect(transition).not.toHaveBeenCalled();
  const resultId = randomUUID();
  await service.completeStageCheck(input, resultId);
  expect(transition).toHaveBeenCalledWith(
    expect.objectContaining({
      decision: "advance",
      stageId: stage.id,
    }),
  );
  // The buyer agreed in the preceding stage. The accountable agent
  // produced the PDF after the task advanced to the current stage.
  source.detail.stageId = "terms";
  source.assignmentRevision = 1;
  expect(await evidence()).toContain('"sharedDocumentAttached":true');
  expect(output).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: expect.arrayContaining([
            { column: "socialModuleMessageId", method: "eq", value: messageId },
            { column: "variant", method: "eq", value: "output" },
          ]),
        },
      }),
    }),
  );
  for (const required of [output, origin, executor]) {
    required.mockResolvedValueOnce([]);
    expect(await evidence()).toContain('"sharedDocumentAttached":false');
  }
  source.detail.stageId = task.stageId;
  source.assignmentRevision = task.assignmentRevision;
  const followup = {
    profileId: "buyer",
    message: { ...entry.message, id: randomUUID(), workReplyKey: "none" },
  };
  messages.mockResolvedValue([entry, followup]);
  jest.spyOn(internals, "requireInputEvent").mockResolvedValue({
    ...event,
    detail: { messageId: followup.message.id },
  });
  const followupVerdict = randomUUID();
  await service.completeStageCheck(input, followupVerdict);
  expect(transition).toHaveBeenLastCalledWith(
    expect.objectContaining({
      decision: "advance",
      stageId: stage.id,
    }),
  );
});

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
