import { randomUUID } from "node:crypto";
import { Service, type IExecution } from "./index";
import type { ICustomerWorkRunAttachment } from "@sps/rbac/models/subject/sdk/model";
import { funnelDefinitionSchema } from "@sps/crm/models/funnel/sdk/model";
import { ProviderConnections } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/provider-connections";
import { sendWork } from "@sps/shared-third-parties";
import { CoverWork, type IConfirmedCover } from "./image";
import type { IWorkStep } from "./operations";
import { McpWork, type IMcpAdvice } from "./mcp";

it("keeps the settled receipt's executor when delivery follows connection deletion", async () => {
  const service = new Service({} as never);
  const changeProviderWorkByReservationId = jest.fn();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        module: {
          subjectsToIdentities: { providerConnections: async () => [] },
        },
        workLedger: { changeProviderWorkByReservationId },
      },
    },
  } as never);
  jest
    .spyOn(service, "transactionIds")
    .mockResolvedValue(new Map([["reservation", "reservation-id"]]));
  await service["projectExpense"]({
    id: "execution",
    maximum: "1",
    providerMode: "identity",
    providerConnectionId: "deleted-connection",
    storeId: "store",
    state: "delivered",
    terms: { settlementCurrency: "usd" },
  } as IExecution);

  const project = changeProviderWorkByReservationId.mock.calls[0][2];
  expect(
    project({ state: "settled", executorId: "technical-subject" }),
  ).toMatchObject({
    state: "delivered",
    executorId: "technical-subject",
  });
});

it.each([
  { text: '{"complete":true}', expected: "advance" },
  { text: '{"refusal":"Отмените заказ"}', expected: "reject" },
  { text: '{"complete":false}', expected: "stay" },
  { text: "not a decision", expected: "stay" },
])(
  "evaluates the incoming message before replying: $expected ($text)",
  async ({ text, expected }) => {
    const service = new Service({} as never);
    const input = { eventId: "customer-message" };
    const completeStageCheck = jest.fn().mockResolvedValue(true);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            shouldCheckMessageStage: jest.fn().mockResolvedValue(true),
            completeStageCheck,
            stageEntryContinuation: jest.fn().mockResolvedValue(undefined),
          },
        },
      },
    } as never);
    const internals = service as unknown as {
      executeStep: (scope: unknown, step: IWorkStep) => Promise<unknown>;
      previous: () => Promise<unknown>;
      finish: () => Promise<unknown>;
      runPending: (scope: unknown) => Promise<unknown>;
    };
    jest.spyOn(internals, "executeStep").mockResolvedValue({
      id: "verdict",
      state: "delivered",
      result: { text },
    });
    const reply = jest
      .spyOn(internals, "previous")
      .mockResolvedValue({ id: "reply" });
    jest
      .spyOn(internals, "finish")
      .mockResolvedValue({ id: "reply", state: "delivered" });
    const result = await internals.runPending(input);
    if (expected === "stay") {
      expect(completeStageCheck).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: "reply" });
    } else {
      expect(completeStageCheck).toHaveBeenCalledWith(
        { ...input, purpose: "stage-check" },
        "verdict",
        expected === "reject" ? "Отмените заказ" : undefined,
      );
      expect(reply).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: "verdict" });
    }
  },
);

it("resumes a delivered stage entry without another reply or another customer request", async () => {
  const service = new Service({} as never);
  const input = {
    storeId: "store",
    taskId: "task",
    assigneeId: "new-assignee",
    assignmentRevision: 4,
    eventId: "original-request",
    capability: "text",
    stageEntry: {
      stageStateId: "target",
      stageRevision: 8,
      messageId: "original-message",
    },
  };
  const work = {
    completeStageCheck: jest.fn().mockResolvedValue(true),
    stageEntryContinuation: jest
      .fn()
      .mockResolvedValueOnce(input)
      .mockResolvedValue(undefined),
    shouldCheckMessageStage: jest.fn(),
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      task: {
        getWork: jest.fn().mockResolvedValue({
          progression: "linear",
          stage: {
            evidenceInstruction: "The customer received the document.",
            actions: [{ actors: ["ai"], evidence: ["model-result"] }],
          },
        }),
      },
    },
    rbac: { subject: { customerWork: work } },
  } as never);
  jest.spyOn(service, "messageLinks", "get").mockReturnValue({
    find: jest
      .fn()
      .mockResolvedValue([{ socialModuleMessageId: "output-pdf" }]),
  } as never);
  const internals = service as unknown as {
    executeStep: (scope: unknown, step: IWorkStep) => Promise<unknown>;
    previous: () => Promise<unknown>;
    finish: () => Promise<unknown>;
    runPending: (scope: unknown) => Promise<unknown>;
  };
  jest.spyOn(internals, "previous").mockResolvedValue({ id: "reply" });
  jest
    .spyOn(internals, "finish")
    .mockResolvedValue({ id: "reply", state: "delivered" });
  const executeStep = jest.spyOn(internals, "executeStep").mockResolvedValue({
    id: "verified",
    state: "delivered",
    result: { text: '{"complete":true}' },
  });
  const result = await internals.runPending(input);
  expect(result).toEqual({ id: "reply", state: "delivered" });
  const check = {
    ...input,
    purpose: "stage-check",
    stageOutputMessageId: "output-pdf",
  };
  expect(executeStep).toHaveBeenCalledWith(check, {
    operation: "stage-check",
    input: { capability: "decision", messages: [] },
  });
  expect(work.completeStageCheck).toHaveBeenCalledWith(check, "verified");
  expect(work.shouldCheckMessageStage).not.toHaveBeenCalled();
});

it.each(["delivered", "stale"] as const)(
  "acknowledges the dispatched stage revision after a concurrent advance returns %s",
  async (state) => {
    const service = new Service({} as never);
    const input = {
      storeId: randomUUID(),
      taskId: randomUUID(),
      assigneeId: randomUUID(),
      assignmentRevision: 4,
      eventId: randomUUID(),
      capability: "text" as const,
      stageEntry: {
        stageStateId: randomUUID(),
        stageRevision: 8,
        messageId: randomUUID(),
      },
    };
    const continuation = {
      ...input,
      assigneeId: randomUUID(),
      assignmentRevision: 5,
      stageEntry: {
        ...input.stageEntry,
        stageStateId: randomUUID(),
        stageRevision: 10,
      },
    };
    const ack = jest.fn().mockResolvedValue(false);
    const defer = jest.fn();
    const stageEntryContinuation = jest.fn().mockResolvedValue(input);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            stageEntryContinuation,
            prepareReply: jest.fn(),
            ack,
            defer,
          },
        },
      },
    } as never);
    const internals = service as unknown as {
      previous: () => Promise<unknown>;
      finish: () => Promise<unknown>;
    };
    jest
      .spyOn(internals, "previous")
      .mockResolvedValue({ id: "earlier-reply" });
    jest.spyOn(internals, "finish").mockImplementation(async () => {
      stageEntryContinuation.mockResolvedValue(continuation);
      return { id: "earlier-reply", state };
    });
    await expect(service.dispatch(input)).resolves.toEqual({
      id: "earlier-reply",
      state,
    });
    expect(ack).toHaveBeenCalledWith({
      eventId: input.eventId,
      stageEntry: input.stageEntry,
      assignmentRevision: input.assignmentRevision,
      failed: false,
      ...(state === "stale" && { stale: true }),
    });
    expect(defer).toHaveBeenCalledWith({ eventId: input.eventId });
  },
);

it("reconstructs the paid output check with distinct original and delivered messages", async () => {
  const service = new Service({} as never);
  jest.spyOn(service, "findById").mockResolvedValue({
    id: "paid-check",
    stepKey: "stage-entry:8:stage-check",
  } as IExecution);
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: jest.fn().mockResolvedValue([
      { variant: "origin-stage", crmModuleTaskStageId: "work-stage-state" },
      { variant: "event", crmModuleTaskStageId: "original-request" },
    ]),
  } as never);
  jest.spyOn(service, "messageLinks", "get").mockReturnValue({
    find: jest
      .fn()
      .mockResolvedValue([{ socialModuleMessageId: "output-pdf" }]),
  } as never);
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: {
        findById: jest.fn().mockImplementation(async ({ id }) =>
          id === "work-stage-state"
            ? {
                taskId: "task",
                variant: "completed",
                detail: { stageId: "work" },
              }
            : { detail: { messageId: "original-message" } },
        ),
      },
      funnel: {
        taskScopes: jest.fn().mockResolvedValue([{ storeId: "store" }]),
      },
    },
    rbac: {
      subject: {
        workParticipants: {
          find: jest.fn().mockResolvedValue([
            { variant: "requester", subjectId: "requester" },
            { variant: "executor", subjectId: "worker" },
          ]),
        },
      },
    },
  } as never);
  await expect(service.findExecution("paid-check")).resolves.toMatchObject({
    taskId: "task",
    storeId: "store",
    executorId: "worker",
    eventId: "original-request",
    stageEntry: {
      stageStateId: "work-stage-state",
      stageRevision: 8,
      messageId: "original-message",
    },
    stageOutputMessageId: "output-pdf",
  });
});

it.each(["generate", "wait"] as const)(
  "uses the paid cover JEV decision %s before image dispatch",
  async (decision) => {
    const service = new Service({} as never);
    const internals = service as unknown as {
      previous: () => Promise<unknown>;
      executeStep: (input: unknown, step: IWorkStep) => Promise<unknown>;
      execute: (...args: unknown[]) => Promise<unknown>;
      runPending: (input: unknown) => Promise<unknown>;
    };
    const input = { eventId: "event" };
    const reply = "Какой текст оставить на обложке?";
    const deliverReply = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            deliverReply,
            shouldCheckMessageStage: jest.fn().mockResolvedValue(false),
          },
        },
      },
    } as unknown as typeof service.modules);
    const review = {
      operation: "request-routing",
      input: { capability: "decision", messages: [] },
    } satisfies IWorkStep;
    const cover = { review } as unknown as IConfirmedCover;
    const prepare = jest
      .spyOn(CoverWork.prototype, "prepare")
      .mockResolvedValueOnce(cover);
    const advice: IMcpAdvice = {
      stageId: "art",
      publicationId: "publication",
      history: [],
      evidence: "The requested SKU is available.",
    };
    const mcp = jest
      .spyOn(McpWork.prototype, "plan")
      .mockResolvedValue({ advice });
    jest.spyOn(internals, "previous").mockResolvedValue(undefined);
    const step = jest.spyOn(internals, "executeStep").mockResolvedValue({
      id: "review",
      state: "delivered",
      result: {
        text: JSON.stringify({
          decision,
          ...(decision === "wait" && { reply }),
        }),
      },
    });
    const image = jest
      .spyOn(internals, "execute")
      .mockResolvedValue({ id: "image", state: "delivered" });
    try {
      await expect(internals.runPending(input)).resolves.toMatchObject({
        id: decision === "generate" ? "image" : "review",
      });
      expect(step).toHaveBeenCalledWith(input, review);
      expect(review.input.messages).toContainEqual({
        role: "user",
        content: expect.stringContaining(advice.evidence),
      });
      if (decision === "generate") {
        expect(image).toHaveBeenCalledWith(
          input,
          undefined,
          { mcpAdvice: advice },
          cover,
        );
        expect(step.mock.invocationCallOrder[0]).toBeLessThan(
          image.mock.invocationCallOrder[0],
        );
      } else {
        expect(image).not.toHaveBeenCalled();
        expect(deliverReply).toHaveBeenCalledWith({
          ...input,
          executionId: "review",
          text: reply,
        });
      }
    } finally {
      prepare.mockRestore();
      mcp.mockRestore();
    }
  },
);

it.each([undefined, "finish"])(
  "delivers the metered file in chat and closes only on the CRM action (%s)",
  async (actionId) => {
    const service = new Service({} as never);
    const scope = {
      storeId: "store",
      taskId: "task",
      assigneeId: "agent",
      eventId: "event",
      assignmentRevision: 1,
    };
    const execution = {
      ...scope,
      id: "execution",
      executorId: scope.assigneeId,
      stageId: "work",
      publicationId: "publication",
      stepKey: "reply",
      state: "settled",
      maximum: "0",
      result: {
        text: "Готовый раздел приложен.",
        actionId,
        artifact: {
          originalFileId: "document",
          publicationId: "publication",
        },
      },
    } as const;
    const task = {
      stageId: "work",
      publicationId: "publication",
      orderId: "order",
      customerId: "customer",
      revision: 4,
    };
    const stage = {
      instruction: "Составь бриф",
      name: "Работа",
      workFunding: { orderFormula: true },
      actions: [
        {
          id: "finish",
          actors: ["ai"],
          evidence: ["model-result"],
          outcome: "completed",
        },
      ],
    };
    const deliverReply = jest.fn();
    const publishResultFromRun = jest.fn();
    const transition = jest.fn().mockResolvedValue({
      ...task,
      status: "closed",
      outcome: "completed",
    });

    jest.spyOn(service, "findExecution").mockResolvedValue(execution as never);
    jest
      .spyOn(
        service as unknown as {
          withContext: (value: unknown) => Promise<unknown>;
        },
        "withContext",
      )
      .mockImplementation(async (value) => value);
    jest
      .spyOn(service, "update")
      .mockImplementation(
        async ({ data }) => ({ ...execution, ...data }) as never,
      );
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm: {
        task: {
          withWork: async (
            _input: unknown,
            operation: (value: object) => unknown,
          ) => operation({ task, stage }),
          get: jest.fn().mockResolvedValue(task),
          transition,
        },
      },
      rbac: {
        subject: {
          customerWork: { deliverReply },
          orderWork: { publishResultFromRun },
        },
      },
    } as never);

    await expect(service["finish"](execution as never)).resolves.toEqual({
      id: execution.id,
      state: "delivered",
    });
    expect(deliverReply).toHaveBeenCalledWith(
      expect.objectContaining({
        ...scope,
        executionId: execution.id,
        text: execution.result.text,
        workDocumentId: "document",
      }),
    );
    expect(publishResultFromRun).not.toHaveBeenCalled();
    if (actionId) {
      expect(transition).toHaveBeenCalledWith(
        expect.objectContaining({
          actionId,
          operationKey: "work-transition:event:4",
          evidence: { kind: "model-result" },
        }),
      );
    } else {
      expect(transition).not.toHaveBeenCalled();
    }
  },
);

it.each([
  { scenario: "a clarification", artifactText: null },
  { scenario: "a failed PDF conversion", artifactText: "Private PDF content" },
])("records the customer reply for $scenario", async ({ artifactText }) => {
  const question = [
    "1. What is your budget for this period?",
    "2. Which channels are included? " + "Additional context. ".repeat(30),
    "3. Does the total include both channels?",
  ].join("\n");
  const service = new Service({} as never);
  const internals = service as unknown as {
    execute: Service["execute"];
    prepare: Service["prepare"];
    recordReply: Service["recordReply"];
    finish: Service["finish"];
  };
  jest.spyOn(internals, "prepare").mockResolvedValue({
    execution: { id: "execution" },
    outgoing: {
      secret: "test-credential",
      request: {
        capability: "text",
        provider: "openai",
        artifact: "pdf",
        messages: [],
        stageClarification: "Please clarify.",
        inputUsdPerMillion: "1",
        outputUsdPerMillion: "1",
      },
    },
  } as never);
  const preparePdfResult = jest
    .fn()
    .mockRejectedValue(new Error("conversion failed"));
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: { subject: { orderWork: { preparePdfResult } } },
  } as never);
  const record = jest
    .spyOn(internals, "recordReply")
    .mockResolvedValue({} as never);
  jest
    .spyOn(internals, "finish")
    .mockResolvedValue({ id: "execution", state: "delivered" });
  const network = jest.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      id: "completion",
      usage: { prompt_tokens: 10, completion_tokens: 200 },
      choices: [
        {
          message: {
            content: JSON.stringify({
              reply: artifactText ?? "",
              clarification: question,
              artifactText,
            }),
          },
        },
      ],
    }),
  );
  try {
    await internals.execute({} as never);
    expect(record.mock.calls[0][1].text).toBe(artifactText ? "" : question);
    expect(preparePdfResult).toHaveBeenCalledTimes(artifactText ? 1 : 0);
  } finally {
    network.mockRestore();
  }
});

async function prepareStageReply(
  provider: "openai" | "openrouter",
  hasKnowledge: boolean,
  configured?: {
    stageModel?: { modelId: string; reasoning?: "medium" | "high" };
    requestedModelId?: string;
    providers: ProviderConnections;
  },
  mcpAdvice?: IMcpAdvice,
  attachments?: { sources: ICustomerWorkRunAttachment[]; findById: jest.Mock },
  originalRequesterId?: string,
) {
  const input = {
    storeId: "store",
    taskId: "task",
    eventId: "event",
    assigneeId: "employee",
    assignmentRevision: 1,
    capability: "text" as const,
  };
  const task = {
    customerId: "customer",
    assigneeKind: "ai",
    publicationId: "publication",
    stageId: "colors",
    openingKey: "customer-work",
  };
  const draftStage = {
    id: "colors",
    name: "Colors",
    instruction:
      "Record the product colors. Keep wholesale prices confidential.",
    ...(configured?.stageModel && {
      provider: configured.stageModel,
    }),
    actions: [
      {
        id: "allowed",
        name: "Allowed",
        actors: ["ai"],
        evidence: ["model-result"],
        nextStageId: "font",
      },
      {
        id: "manager-only",
        name: "Manager only",
        actors: ["manager"],
        evidence: ["model-result"],
        nextStageId: "font",
      },
    ],
  };
  const [stage] = funnelDefinitionSchema.parse({
    initialStageId: draftStage.id,
    stages: [draftStage],
  }).stages;
  const funding = {
    payer: "store-owner",
    currencyId: "currency",
    maxTaskAmount: "30",
    maxRunAmount: "10",
    ...(originalRequesterId && { workTariff: { reserveUsd: "1" } }),
  };
  const customerMessage = {
    role: "user",
    content:
      "What collection is this chair from? Cream, green and ochre are confirmed.",
  };
  const context = {
    inputAttachments: attachments?.sources,
    requestedModelId: configured?.requestedModelId,
    messages: hasKnowledge
      ? [
          {
            role: "system",
            content: "Current references\nCollection: Line A17",
          },
          customerMessage,
        ]
      : [customerMessage],
    knowledgeSourceIds: hasKnowledge ? ["catalogue"] : [],
    sourceVersions: hasKnowledge
      ? [{ id: "catalogue", version: "version" }]
      : [],
  };
  const model = provider === "openai" ? "gpt-4.1-mini" : "openai/gpt-4.1-mini";
  const binding = {
    mode: "server",
    provider,
    model,
    ownerId: "owner",
    terms: {
      maxInputTokens: 32000,
      maxOutputTokens: 1100,
      maxCostUsd: "1",
      inputUsdPerMillion: "0.4",
      outputUsdPerMillion: "1.6",
      settlementCurrency: "usd",
      workMultiplier: "1",
    },
  };
  const service = new Service({
    atomic: async (_key: string, operation: () => Promise<unknown>) =>
      operation(),
  } as never);
  jest.spyOn(service, "find").mockResolvedValue([]);
  const created = jest
    .spyOn(service, "create")
    .mockImplementation(async ({ data }) => ({ ...data, id: "execution" }));
  jest.spyOn(service, "update").mockImplementation(async ({ data }) => ({
    ...(await created.mock.results[0].value),
    ...data,
  }));
  const reservation = {
    executionId: "execution",
    variant: "reservation",
    billingModuleTransactionId: "reservation",
  };
  jest.spyOn(service, "transactionLinks", "get").mockReturnValue({
    find: jest.fn().mockResolvedValue([reservation]),
    create: jest.fn(),
  } as never);
  const reserve = jest.fn().mockResolvedValue({ id: "reservation" });
  const createStageLink = jest.fn();
  const createParticipant = jest.fn();
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    link: createStageLink,
    find: jest.fn().mockResolvedValue([]),
  } as never);
  const changeProviderWorkByReservationId = jest.fn();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    fileStorage: {
      file: { privateContent: { findById: attachments?.findById } },
    },
    crm: {
      task: {
        withWork: async (
          _scope: unknown,
          operation: (work: unknown) => Promise<unknown>,
        ) =>
          operation({
            task,
            stage,
            funding,
            eventActorId: originalRequesterId && input.assigneeId,
            event: {
              variant: "history",
              ...(originalRequesterId && {
                kind: "stage-entry",
                detail: { workRequestEventId: "original-event" },
              }),
            },
          }),
      },
      tasksToStages: {
        stateForTask: jest.fn().mockResolvedValue({ id: "stage-state" }),
      },
    },
    rbac: {
      subject: {
        workParticipants: { create: createParticipant },
        customerWork: {
          contextForRun: jest.fn().mockResolvedValue(context),
          workFunding: jest.fn().mockResolvedValue(funding),
          reserveRequest: jest.fn().mockResolvedValue({
            id: "original-hold",
            actorId: originalRequesterId,
          }),
        },
        providerConnections: configured?.providers ?? {
          workScope: jest.fn(),
          resolveWork: jest.fn().mockResolvedValue(binding),
          workCredential: jest.fn().mockResolvedValue("test-credential"),
        },
        workPayment: {
          select: jest.fn(async ({ payerId, recipientId, payer }) => ({
            payerId,
            recipientId,
            workFunding: {
              payer,
              payerWalletId: "wallet",
              recipientWalletId: "recipient",
              precision: 12,
            },
          })),
        },
        workLedger: { reserve, changeProviderWorkByReservationId },
      },
    },
  } as never);
  const result = await service["prepare"](
    input,
    undefined,
    mcpAdvice ? { mcpAdvice } : undefined,
  );
  expect(created).toHaveBeenCalledWith({
    data: expect.objectContaining({
      budget: expect.objectContaining({ scope: "task" }),
    }),
  });
  expect(reserve).toHaveBeenCalledWith(
    expect.objectContaining({
      executionId: "execution",
      operationKey: "work:execution",
      storeId: input.storeId,
      actorId: originalRequesterId ?? task.customerId,
    }),
  );
  expect(createStageLink).toHaveBeenCalledWith({
    executionId: "execution",
    crmModuleTaskStageId: "stage-state",
    crmModuleTaskStageEventId: input.eventId,
  });
  expect(createParticipant.mock.calls).toEqual([
    [
      {
        data: {
          executionId: "execution",
          variant: "requester",
          origin: true,
          subjectId: originalRequesterId ?? task.customerId,
        },
      },
    ],
    [
      {
        data: {
          executionId: "execution",
          variant: "executor",
          origin: true,
          subjectId: input.assigneeId,
        },
      },
    ],
  ]);
  expect(changeProviderWorkByReservationId).toHaveBeenCalledWith(
    input.storeId,
    "reservation",
    expect.any(Function),
  );
  const projected = changeProviderWorkByReservationId.mock.calls[0][2](null);
  for (const field of ["executionId", "stepKey", "eventId", "publicationId"]) {
    expect(projected).not.toHaveProperty(field);
  }
  const request = result.outgoing?.request;
  if (request?.capability !== "text") {
    throw new Error("Expected a text stage reply");
  }
  return request;
}

it("sends every original file from the triggering message to the reply model and rejects a changed digest", async () => {
  const sources = [
    {
      id: "first",
      messageId: "message",
      digest: "txt-digest",
      name: "brief.txt",
      mimeType: "application/octet-stream",
    },
    {
      id: "second",
      messageId: "message",
      digest: "image-digest",
      name: "reference.png",
      mimeType: "image/png",
    },
  ];
  const bytes = [
    Buffer.from("brief"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM+0AAAAASUVORK5CYII=",
      "base64",
    ),
  ];
  const findById = jest
    .fn()
    .mockResolvedValueOnce({ digest: sources[0].digest, bytes: bytes[0] })
    .mockResolvedValueOnce({ digest: sources[1].digest, bytes: bytes[1] });
  const request = await prepareStageReply(
    "openai",
    false,
    undefined,
    undefined,
    { sources, findById },
  );
  expect(request.inputFiles).toEqual(
    sources.map(({ name, mimeType }, index) => ({
      name,
      mimeType,
      bytes: bytes[index],
    })),
  );
  expect(findById.mock.calls.map(([lookup]) => lookup)).toEqual(
    sources.map(({ id, digest }) => ({ id, digest })),
  );
  findById.mockResolvedValueOnce(null);
  await expect(
    prepareStageReply("openai", false, undefined, undefined, {
      sources,
      findById,
    }),
  ).rejects.toThrow("message attachment is unavailable");
});

it("uses MCP results as tool messages before allowing the published stage action", async () => {
  const call = {
    id: "stock-1",
    type: "function" as const,
    function: { name: "read_stock", arguments: "{}" },
  };
  const history = [
    { role: "assistant" as const, content: "", tool_calls: [call] },
    {
      role: "tool" as const,
      tool_call_id: call.id,
      content: '{"inStock":true}',
    },
  ];
  const request = await prepareStageReply("openai", false, undefined, {
    stageId: "colors",
    publicationId: "publication",
    evidence: "",
    history,
  });
  const network = jest.fn(async () =>
    Response.json({
      id: "completion",
      status: "completed",
      usage: { input_tokens: 100, output_tokens: 20 },
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: JSON.stringify({
                decision: {
                  kind: "advance",
                  actionId: "allowed",
                  reply: "Confirmed",
                },
              }),
            },
          ],
        },
      ],
    }),
  );
  await expect(sendWork(request, "fixture", network)).resolves.toMatchObject({
    actionId: "allowed",
    text: "Confirmed",
  });
  const [, init] = network.mock.calls[0] as unknown as [string, RequestInit];
  const body = JSON.parse(String(init.body));
  expect(body.input.slice(-2)).toEqual([
    { type: "function_call", call_id: call.id, ...call.function },
    {
      type: "function_call_output",
      call_id: call.id,
      output: history[1].content,
    },
  ]);
  expect(body.text.format.name).toBe("crm_stage_decision");
  expect(JSON.stringify(body.text.format)).not.toContain("manager-only");
});

it.each([
  {
    stageModel: { modelId: "gpt-6.2-astra", reasoning: "medium" },
    requestedModelId: "gpt-4.1-mini",
    model: "gpt-6.2-astra",
    reasoning: "medium",
  },
  {
    stageModel: { modelId: "gpt-6.2-astra", reasoning: "high" },
    model: "gpt-6.2-astra",
    reasoning: "high",
  },
  { model: "gpt-6.2-astra", reasoning: "high" },
  {
    stageModel: { modelId: "gpt-5.4-mini-2026-03-17", reasoning: "high" },
    model: "gpt-5.4-mini-2026-03-17",
    reasoning: "high",
  },
  {
    requestedModelId: "gpt-4.1-mini",
    model: "gpt-4.1-mini",
    reasoning: undefined,
  },
] satisfies Array<{
  stageModel?: { modelId: string; reasoning?: "medium" | "high" };
  requestedModelId?: string;
  model: string;
  reasoning?: string;
}>)(
  "sends OpenAI model $model from persisted stage settings or the existing buyer selection",
  async ({ stageModel, requestedModelId, model, reasoning }) => {
    const env = jest.replaceProperty(process, "env", {
      ...process.env,
      OPEN_AI_API_KEY: "offline-stage-model-test",
    });
    try {
      const providers = new ProviderConnections(
        {
          findById: jest.fn().mockResolvedValue({ variant: "agent" }),
          modules: {
            billing: {
              currency: {
                findById: jest
                  .fn()
                  .mockResolvedValue({ id: "currency", slug: "usd" }),
              },
            },
          },
          module: {
            subjectsToEcommerceModuleStores: {
              find: jest.fn().mockResolvedValue([{ subjectId: "owner" }]),
            },
          },
        } as never,
        {} as never,
      );
      const request = await prepareStageReply("openai", false, {
        stageModel,
        requestedModelId,
        providers,
      });
      const post = jest
        .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
        .mockResolvedValue(
          Response.json({
            id: "offline-completion",
            usage: { prompt_tokens: 8, completion_tokens: 2 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: {
                      kind: "clarify",
                      clarification: "Confirm the colors",
                    },
                  }),
                },
              },
            ],
          }),
        );
      await sendWork(request, "offline-stage-model-test", post);
      const [route, init] = post.mock.calls[0];
      expect(route).toBe("https://api.openai.com/v1/chat/completions");
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe(model);
      expect(body.response_format.type).toBe("json_schema");
      if (reasoning) {
        expect(body.reasoning_effort).toBe(reasoning);
      } else {
        expect(body).not.toHaveProperty("reasoning_effort");
      }
    } finally {
      env.restore();
    }
  },
);

it.each([
  {
    provider: "openai" as const,
    reply: "decision.reply",
    clarification: "decision.clarification",
  },
  {
    provider: "openrouter" as const,
    reply: "reply",
    clarification: "field clarification",
  },
])(
  "asks $provider to answer a catalog question alongside stage evidence",
  async ({ provider, reply, clarification }) => {
    const request = await prepareStageReply(provider, true);
    const [instructions, reference, question] = request.messages;

    expect(instructions.content).toContain(
      "direct questions about this product or service first",
    );
    expect(instructions.content).toContain(
      "even when the same customer message also supplies stage evidence",
    );
    expect(instructions.content).toContain(
      "Respect any explicit stage restrictions",
    );
    expect(instructions.content).toContain(
      "Use the evidence alone to decide whether the stage can advance",
    );
    expect(instructions.content).toContain(
      "Keep wholesale prices confidential",
    );
    expect(instructions.content).toContain(reply);
    expect(instructions.content).toContain(clarification);
    expect(question.content).toContain("What collection is this chair from?");
    expect(reference.content).toContain("Collection: Line A17");
    expect(request.actions?.map(({ id }) => id)).toEqual(["allowed"]);
  },
);

it("attributes a queued metered stage to the original buyer's request", async () => {
  await prepareStageReply(
    "openai",
    false,
    undefined,
    undefined,
    undefined,
    "buyer",
  );
});

it("uses the ordinary evidence instructions when the stage has no permitted references", async () => {
  const request = await prepareStageReply("openai", false);

  expect(request.messages[0].content).not.toContain(
    "using the supplied Current references",
  );
  expect(request.messages[0].content).toContain(
    "Choose based on the current stage's evidence only",
  );
});

it("returns each execution and reservation pair when IDs repeat", async () => {
  const service = new Service({} as never);
  const links = [
    { executionId: "first", billingModuleTransactionId: "A" },
    { executionId: "first", billingModuleTransactionId: "B" },
    { executionId: "first", billingModuleTransactionId: "A" },
    { executionId: "second", billingModuleTransactionId: "B" },
  ];
  const findLinks = jest.fn().mockResolvedValue(links);
  jest
    .spyOn(service, "transactionLinks", "get")
    .mockReturnValue({ find: findLinks } as never);
  jest
    .spyOn(service, "find")
    .mockResolvedValue([{ id: "first" }, { id: "second" }] as never);
  jest
    .spyOn(
      service as unknown as {
        withContext(row: { id: string }): Promise<{ id: string }>;
      },
      "withContext",
    )
    .mockImplementation(async (row) => row);

  expect(await service.byReservationTransactionIds(["A", "B"])).toEqual([
    { id: "first", billingModuleTransactionId: "A" },
    { id: "first", billingModuleTransactionId: "B" },
    { id: "second", billingModuleTransactionId: "B" },
  ]);
  expect(findLinks).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          {
            column: "billingModuleTransactionId",
            method: "inArray",
            value: ["A", "B"],
          },
          { column: "variant", method: "eq", value: "reservation" },
        ],
      },
    },
  });
});

it("recovers a paid execution from the store's reservation ID", async () => {
  const service = new Service({} as never);
  const record = {
    id: "reservation",
    storeId: "store",
    providerWork: { providerMode: "server" },
  } as const;
  const execution = {
    id: "execution",
    storeId: "store",
    state: "settled",
    providerMode: "server",
    billingModuleTransactionId: record.id,
  };
  const lookup = jest
    .spyOn(service, "byReservationTransactionIds")
    .mockResolvedValue([execution as never]);
  const finish = jest
    .spyOn(
      service as unknown as { finish: (value: unknown) => Promise<unknown> },
      "finish",
    )
    .mockResolvedValue(undefined);
  jest
    .spyOn(service, "modules", "get")
    .mockReturnValue({ rbac: { subject: { workLedger: {} } } } as never);

  await service["reconcileOne"](record as never);
  expect(lookup).toHaveBeenCalledWith([record.id]);
  expect(finish).toHaveBeenCalledWith(execution);

  await service["reconcileOne"]({
    ...record,
    storeId: "unrelated-store",
  } as never);
  expect(finish).toHaveBeenCalledTimes(1);
});
