/**
 * BDD Suite: paid operations in an assigned service or worker conversation.
 * Given: a verified task assignment and a published stage with a configured output.
 * When: a provider operation runs or a recorded execution resumes.
 * Then: the worker applies the result to that assignment and funds only the selected operations.
 */
import { randomUUID } from "node:crypto";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { Service, type IExecution } from "./index";
import type { ICustomerWorkRunAttachment } from "@sps/rbac/models/subject/sdk/model";
import { funnelDefinitionSchema } from "@sps/crm/models/funnel/sdk/model";
import { ProviderConnections } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/provider-connections";
import {
  OPEN_AI_IMAGE_WORK_MODEL,
  estimateWork,
  sendWork,
  type IWorkRequest,
} from "@sps/shared-third-parties";
import { serviceStageContext } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work/utils";
import {
  Operations,
  workStepDigest,
  type IWorkStep,
  type IWorkPlan,
} from "./operations";
import { McpWork, type IMcpAdvice } from "./mcp";

it("rejects a provider projection when the execution has lost its pinned connection", async () => {
  const service = new Service({} as never);
  const changeProviderWork = jest.fn();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        module: {
          subjectsToIdentities: {
            historicalProviderConnection: async () => undefined,
          },
        },
        workLedger: { changeProviderWork },
      },
    },
  } as never);
  jest
    .spyOn(service, "transactionIds")
    .mockResolvedValue(new Map([["reservation", "reservation-id"]]));
  await expect(
    service["projectExpense"]({
      id: "execution",
      maximum: "1",
      providerMode: "identity",
      providerConnectionId: "deleted-connection",
      providerIdentityId: "identity",
      storeId: "store",
      state: "delivered",
      terms: { settlementCurrency: "usd" },
    } as IExecution),
  ).rejects.toThrow("provider connection");
  expect(changeProviderWork).not.toHaveBeenCalled();
});

const refusedMessageId = randomUUID();

it.each([
  { text: '{"complete":true}', expected: "advance", outcome: "legacy_advance" },
  {
    text: JSON.stringify({ refusalMessageId: refusedMessageId }),
    expected: "reject",
    outcome: "cancel",
  },
  { text: '{"complete":false}', expected: "reply", outcome: "stay_reply" },
  { text: "not a decision", expected: "reply", outcome: "stay" },
  { text: '{"route":"stay"}', expected: "check-only", outcome: "stay" },
  { text: "", expected: "check-only", outcome: "stay", checkOnly: true },
  {
    text: '{"route":"stay_result"}',
    expected: "reply",
    outcome: "stay",
    providerAnswer: {
      type: "choice",
      name: "stage_progress",
      choice: "stay_reply",
    },
  },
  { text: '{"route":"complete"}', expected: "advance", outcome: "complete" },
])(
  "evaluates the incoming message before replying: $expected ($text)",
  async ({ text, expected, outcome, checkOnly, providerAnswer }) => {
    const service = new Service({} as never);
    const input = { eventId: "customer-message" };
    const completeStageCheck = jest
      .fn()
      .mockResolvedValue(expected === "advance" || expected === "reject");
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm: { task: { get: jest.fn().mockResolvedValue({}) } },
      rbac: {
        subject: {
          customerWork: {
            skillSelectionContext: async () => undefined,
            shouldCheckMessageStage: jest
              .fn()
              .mockResolvedValue(checkOnly ? "check-only" : "with-reply"),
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
      messageId: refusedMessageId,
      requestDigest: "a".repeat(64),
      result: { text, decisionAnswer: providerAnswer },
    });
    const reply = jest
      .spyOn(internals, "previous")
      .mockResolvedValue({ id: "reply" });
    jest
      .spyOn(internals, "finish")
      .mockResolvedValue({ id: "reply", state: "delivered" });
    const result = await internals.runPending(input);
    expect(completeStageCheck).toHaveBeenCalledWith(
      { ...input, purpose: "stage-check" },
      "verdict",
      expect.objectContaining({
        outcome,
        ...(expected === "reject" && {
          legacyRefusalMessageId: refusedMessageId,
        }),
      }),
    );
    expect(completeStageCheck.mock.calls[0][2]).not.toHaveProperty(
      "configurationDigest",
    );
    if (expected === "reply") {
      expect(result).toMatchObject({ id: "reply" });
    } else {
      expect(reply).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: "verdict" });
    }
  },
);

it.each([
  { text: '{"complete":false}', verdict: "stay", action: "reply" },
  {
    text: '{"complete":false,"response":"revise"}',
    verdict: "stay",
    action: "result",
  },
  {
    text: '{"complete":false,"response":"reply"}',
    verdict: "stay",
    action: "reply",
  },
  { text: '{"complete":true}', verdict: "not-applied", action: "reply" },
  { text: "", verdict: "not-applied", action: "reply" },
])(
  "runs the chosen same-stage response after a single check: $text",
  async ({ text, action, verdict }) => {
    const service = new Service({} as never);
    const input = {
      taskId: randomUUID(),
      storeId: randomUUID(),
      assigneeId: randomUUID(),
      eventId: randomUUID(),
      assignmentRevision: 1,
      capability: "text" as const,
    };
    const completeStageCheck = jest.fn().mockResolvedValue(false);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            skillSelectionContext: async () => undefined,
            shouldCheckMessageStage: async () => true,
            completeStageCheck,
            openPublicSearchForRun: async () => undefined,
          },
        },
      },
    } as never);
    const check = jest
      .spyOn(service as never, "executeStep")
      .mockResolvedValue({
        id: randomUUID(),
        state: "delivered",
        stageId: "draft",
        publicationId: null,
        result: { text },
      } as never);
    jest.spyOn(service as never, "previous").mockResolvedValue(null as never);
    const plan = jest.spyOn(Operations.prototype, "plan").mockResolvedValue({});
    const mcp = jest.spyOn(McpWork.prototype, "plan").mockResolvedValue({});
    const execute = jest.spyOn(service as never, "execute").mockResolvedValue({
      id: randomUUID(),
      state: "delivered",
    } as never);
    try {
      await service["runPending"](input);
      expect(check).toHaveBeenCalledTimes(1);
      expect(completeStageCheck).toHaveBeenCalledTimes(1);
      expect(execute).toHaveBeenCalledWith(input, undefined, {
        stageResponse: {
          stageId: "draft",
          publicationId: null,
          action,
          verdict,
        },
      });
    } finally {
      plan.mockRestore();
      mcp.mockRestore();
    }
  },
);

it("finishes a billed stage decision when the provider declined to choose", async () => {
  const service = new Service({
    atomic: (_: string, operation: () => Promise<unknown>) => operation(),
  } as never);
  const check = {
    id: randomUUID(),
    stepKey: "stage-check",
    state: "settled",
    result: {
      text: "",
      decisionAnswer: { type: "refusal", name: "stage_progress" },
    },
  } as IExecution;
  jest.spyOn(service, "findExecution").mockResolvedValue(check);
  const change = jest.spyOn(service as never, "change").mockResolvedValue({
    ...check,
    state: "delivered",
  } as never);
  await expect(service["finish"](check)).resolves.toEqual({
    id: check.id,
    state: "delivered",
  });
  expect(change).toHaveBeenCalledWith({
    id: check.id,
    data: expect.objectContaining({ state: "delivered" }),
  });
});

it("marks an outdated stage Decision stale and skips its reply or production", async () => {
  const service = new Service({
    atomic: (_: string, operation: () => Promise<unknown>) => operation(),
  } as never);
  const messageId = randomUUID();
  const input = {
    taskId: randomUUID(),
    storeId: randomUUID(),
    assigneeId: randomUUID(),
    eventId: messageId,
    messageId,
    assignmentRevision: 1,
    capability: "text" as const,
  };
  const configurationDigest = "c".repeat(64);
  const check = {
    id: randomUUID(),
    state: "delivered",
    stageId: "selection",
    publicationId: randomUUID(),
    requestDigest: `stage-check:v1:${"a".repeat(64)}:${configurationDigest}`,
    result: { text: '{"route":"advance_result"}' },
  };
  const completeStageCheck = jest
    .fn()
    .mockResolvedValue("configuration-changed");
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        customerWork: {
          skillSelectionContext: async () => undefined,
          shouldCheckMessageStage: async () => "with-reply",
          completeStageCheck,
        },
      },
    },
  } as never);
  jest.spyOn(service as never, "executeStep").mockResolvedValue(check as never);
  const change = jest
    .spyOn(service as never, "change")
    .mockResolvedValue({ ...check, state: "stale" } as never);
  const execute = jest.spyOn(service as never, "execute");
  await expect(service["runPending"](input)).resolves.toEqual({
    id: check.id,
    state: "stale",
  });
  expect(completeStageCheck).toHaveBeenCalledWith(
    { ...input, purpose: "stage-check" },
    check.id,
    expect.objectContaining({ configurationDigest, outcome: "advance_result" }),
  );
  expect(change).toHaveBeenCalledWith({
    id: check.id,
    data: expect.objectContaining({ state: "stale" }),
  });
  expect(execute).not.toHaveBeenCalled();
});

it.each([
  { outcome: "advance_result", action: "result", advance: true, resume: false },
  { outcome: "advance_reply", action: "reply", advance: true, resume: false },
  { outcome: "stay_result", action: "result", advance: false, resume: false },
  { outcome: "stay_reply", action: "reply", advance: false, resume: false },
  { outcome: "advance_result", action: "result", advance: true, resume: true },
  { outcome: "advance_reply", action: "reply", advance: true, resume: true },
] as const)(
  "dispatches $outcome without a second request-routing decision (resume $resume)",
  async ({ outcome, action, advance, resume }) => {
    const service = new Service({} as never);
    const messageId = randomUUID();
    const input = {
      storeId: randomUUID(),
      taskId: randomUUID(),
      assigneeId: randomUUID(),
      eventId: messageId,
      messageId,
      assignmentRevision: 1,
      capability: "text" as const,
    };
    const publicationId = randomUUID();
    const productionStage = {
      id: "production",
      output: "image",
      operations: ["request-routing"],
    };
    const selectionStage = { id: "selection", output: "chat" };
    const initialStageId = advance ? selectionStage.id : productionStage.id;
    const executionId = randomUUID();
    const continuation = {
      ...input,
      stageEntry: {
        stageStateId: randomUUID(),
        stageRevision: 2,
        messageId,
      },
    };
    const decisionExecution = {
      id: executionId,
      taskId: input.taskId,
      storeId: input.storeId,
      eventId: input.eventId,
      executorId: input.assigneeId,
      assignmentRevision: input.assignmentRevision,
      state: "delivered",
      stageId: initialStageId,
      publicationId,
      decisionInput: {
        questions: [
          {
            type: "choice",
            name: "stage_progress",
            choices: [{ value: resume ? "stay_reply" : outcome }],
          },
        ],
      },
      result: {
        text: JSON.stringify({ route: outcome }),
        decisionAnswer: {
          type: "choice",
          name: "stage_progress",
          choice: outcome,
          confidence: 0.57,
          probabilities: [{ value: outcome, probability: 0.57 }],
        },
      },
    };
    const completeStageCheck = jest.fn().mockResolvedValue(advance);
    const contextForRun = jest.fn().mockResolvedValue({
      messages: [{ role: "user", content: "Can we make it larger?" }],
      knowledgeSourceIds: [],
    });
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm: {
        task: {
          getWork: async () => ({
            task: {
              id: input.taskId,
              storeId: input.storeId,
              orderId: "order",
              publicationId,
            },
            stage: productionStage,
          }),
        },
      },
      rbac: {
        subject: {
          customerWork: {
            skillSelectionContext: async () => undefined,
            shouldCheckMessageStage: async () => true,
            completeStageCheck,
            stageEntryContinuation: async () => continuation,
            stageEntryDecision: async () => ({
              executionId,
              stageId: productionStage.id,
              publicationId,
            }),
            contextForRun,
            openMcpForRun: async () => undefined,
            openPublicSearchForRun: async () => undefined,
          },
        },
      },
    } as never);
    jest
      .spyOn(service, "findExecution")
      .mockResolvedValue(decisionExecution as never);
    jest.spyOn(service as never, "previous").mockResolvedValue(null as never);
    const runStep = jest
      .spyOn(service as never, "executeStep")
      .mockResolvedValue(decisionExecution as never);
    const execute = jest.spyOn(service as never, "execute").mockResolvedValue({
      id: "customer-response",
      state: "delivered",
    } as never);

    await expect(
      service["runPending"](resume ? continuation : input),
    ).resolves.toMatchObject({
      id: "customer-response",
      state: "delivered",
    });
    if (resume) {
      expect(completeStageCheck).not.toHaveBeenCalled();
      expect(runStep).not.toHaveBeenCalled();
    } else {
      expect(completeStageCheck).toHaveBeenCalledWith(
        { ...input, purpose: "stage-check" },
        executionId,
        expect.objectContaining({
          stageId: initialStageId,
          publicationId,
          outcome,
        }),
      );
      expect(runStep).toHaveBeenCalledTimes(1);
      expect(runStep).toHaveBeenCalledWith(
        { ...input, purpose: "stage-check" },
        {
          operation: "stage-check",
          input: { capability: "decision", messages: [] },
        },
      );
    }
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(
      advance ? continuation : input,
      undefined,
      {
        stageResponse: {
          stageId: productionStage.id,
          publicationId,
          action,
          verdict: advance ? "advance" : "stay",
        },
      },
    );
  },
);

it("replays the recorded decision for a closed task after its output format changes", async () => {
  const service = new Service({} as never);
  const input = {
    taskId: randomUUID(),
    eventId: randomUUID(),
    storeId: randomUUID(),
    assigneeId: randomUUID(),
    assignmentRevision: 1,
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: {
        findByIdEvent: async () => ({
          ...input,
          id: input.eventId,
          pending: false,
        }),
      },
      task: {
        get: async () => ({
          status: "closed",
          outcome: "closed-without-result",
        }),
      },
    },
  } as never);
  const executionId = randomUUID();
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: jest
      .fn()
      .mockResolvedValueOnce([{ executionId }])
      .mockResolvedValueOnce([]),
  } as never);
  jest.spyOn(service, "find").mockResolvedValue([]);
  const internals = service as unknown as {
    previous: (request: { capability: string }) => Promise<unknown>;
    completedStageEntryReply: (scope: typeof input) => Promise<unknown>;
  };
  jest
    .spyOn(internals, "previous")
    .mockImplementation(async ({ capability }) =>
      capability === "decision"
        ? {
            id: executionId,
            state: "delivered",
            result: { text: '{"refusal":"Please cancel the whole order."}' },
          }
        : undefined,
    );
  expect(await internals.completedStageEntryReply(input)).toEqual({
    id: executionId,
    state: "delivered",
  });
});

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
    skillSelectionContext: async () => undefined,
    shouldCheckMessageStage: jest.fn(),
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      task: {
        getWork: jest.fn().mockResolvedValue({
          isServiceOrder: true,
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
  expect(executeStep).not.toHaveBeenCalled();
  expect(work.completeStageCheck).not.toHaveBeenCalled();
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

it.each(["message", "system"])(
  "reconstructs a %s-origin paid output check from its own source",
  async (source) => {
    const service = new Service({} as never);
    jest.spyOn(service, "findById").mockResolvedValue({
      id: "paid-check",
      stepKey: "stage-entry:8:stage-check",
    } as IExecution);
    jest.spyOn(service, "stageLinks", "get").mockReturnValue({
      find: jest
        .fn()
        .mockResolvedValue([
          { variant: "origin-stage", crmModuleTaskStageId: "work-stage-state" },
          ...(source === "system"
            ? [{ variant: "event", crmModuleTaskStageId: "original-request" }]
            : []),
        ]),
    } as never);
    jest.spyOn(service, "messageLinks", "get").mockReturnValue({
      find: jest.fn().mockResolvedValue([
        { variant: "input", socialModuleMessageId: "output-pdf" },
        { variant: "origin-input", socialModuleMessageId: "original-message" },
      ]),
    } as never);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm: {
        tasksToStages: {
          findByIdEvent: jest.fn().mockImplementation(async ({ id }) => {
            expect(id).toBe("work-stage-state");
            return {
              taskId: "task",
              variant: "completed",
              detail: { stageId: "work" },
            };
          }),
        },
      },
      ecommerce: {
        storesToCrmModuleFunnels: {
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
      eventId: source === "system" ? "original-request" : "original-message",
      ...(source === "message" && { messageId: "original-message" }),
      stageEntry: {
        stageStateId: "work-stage-state",
        stageRevision: 8,
        messageId: "original-message",
      },
      stageOutputMessageId: "output-pdf",
    });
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
          previewFileId: "preview",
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
    const publishResultFromRun = jest.fn().mockResolvedValue({
      messageFileId: "document",
      previewFileId: "preview",
    });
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
      fileStorage: {
        file: {
          privateContent: {
            findById: jest.fn(async ({ id }) => ({
              name: id,
              mimeType: "application/pdf",
              bytes: new Uint8Array([37]),
            })),
          },
        },
      },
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
        orderResultFileId: "document",
      }),
    );
    expect(publishResultFromRun).toHaveBeenCalledTimes(1);
    if (actionId) {
      expect(transition).toHaveBeenCalledWith(
        expect.objectContaining({
          actionId,
          operationKey: "work-transition:event:4",
          evidence: { kind: "model-result", fileId: "document" },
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
    execution: {
      id: "execution",
      storeId: "store",
      executorId: "employee",
      providerMode: "identity",
      provider: "openai",
      providerConnectionId: "connection",
      providerIdentityId: "identity",
      credentialVersion: "v1",
    },
    outgoing: {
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
    crm: {
      task: {
        assignmentForWork: async (current: object) => current,
        withTask: async (_input: unknown, run: (task: object) => unknown) =>
          run({ assigneeKind: "ai", assigneeId: "employee" }),
      },
    },
    rbac: {
      subject: {
        orderWork: { preparePdfResult },
        providerConnections: {
          startRequest: (
            _store: string,
            _subject: string,
            _pin: unknown,
            start: (secret: string) => Promise<Response>,
          ) => ({ response: start("test-credential") }),
        },
      },
    },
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

async function prepareStageWork(
  provider: "openai" | "openrouter",
  hasKnowledge: boolean,
  configured?: {
    stageModel?: { modelId: string; reasoning?: "medium" | "high" };
    requestedModelId?: string;
    storeId?: string;
    subjectId?: string;
    identityId?: string;
    providers: ProviderConnections;
    reserveRequest?: jest.Mock;
    reserve?: jest.Mock;
  },
  mcpAdvice?: IMcpAdvice,
  attachments?: {
    sources: ICustomerWorkRunAttachment[];
    findById: jest.Mock;
    draftPdfId?: string;
  },
  originalRequesterId?: string,
  conversation?: {
    messages: IWorkRequest["messages"];
    catalogMessages?: IWorkRequest["messages"];
    evidence: IWorkPlan["evidence"];
    maxInputTokens: number;
    decision?: boolean;
    checkedReply?: boolean;
    round?: IWorkPlan["mcpRound"];
    output?: "image" | "pdf";
    response?: IWorkPlan["stageResponse"];
    imageOptions?: IWorkPlan["imageOptions"];
    publicSearch?: IWorkPlan["publicSearch"];
    cartOffers?: IWorkRequest["cartOffers"];
    providerOperations?: Awaited<
      ReturnType<Service["latestProviderOperationsForTask"]>
    >;
  },
) {
  const input = {
    storeId: configured?.storeId ?? "store",
    taskId: "task",
    eventId: "event",
    assigneeId: configured?.subjectId ?? "employee",
    assignmentRevision: 1,
    capability: "text" as const,
  };
  const task = {
    id: input.taskId,
    ...((attachments?.draftPdfId || conversation?.output) && {
      orderId: "order",
    }),
    customerId: "customer",
    assigneeId: input.assigneeId,
    assignmentRevision: input.assignmentRevision,
    assigneeKind: "ai",
    publicationId: "publication",
    stageId: "colors",
    openingKey: "customer-work",
  };
  const draftStage = {
    ...(attachments?.draftPdfId && { output: "pdf", invoiceAfterResult: true }),
    ...(conversation?.output && { output: conversation.output }),
    id: "colors",
    name: "Colors",
    instruction:
      "Record the product colors. Keep wholesale prices confidential.",
    ...((conversation?.checkedReply || conversation?.response) && {
      evidenceInstruction: "The buyer confirmed the placement.",
      missingDataInstruction: "Ask which placement they selected.",
    }),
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
    catalogMessages: conversation?.catalogMessages,
    cartOffers: conversation?.cartOffers,
    inputAttachments: attachments?.sources,
    previousStagePdfFileId: attachments?.draftPdfId,
    stageDecisionRequestDigest: conversation?.decision
      ? "c".repeat(64)
      : undefined,
    requestedModelId: configured?.requestedModelId,
    messages:
      conversation?.messages ??
      (hasKnowledge
        ? [
            {
              role: "system",
              content: "Current references\nCollection: Line A17",
            },
            customerMessage,
          ]
        : [customerMessage]),
    knowledgeSourceIds: hasKnowledge ? ["catalogue"] : [],
    sourceVersions: hasKnowledge
      ? [{ id: "catalogue", version: "version" }]
      : [],
  };
  const imageRequest = Boolean(conversation?.imageOptions);
  const model = imageRequest
    ? OPEN_AI_IMAGE_WORK_MODEL
    : provider === "openai"
      ? "gpt-4.1-mini"
      : "openai/gpt-4.1-mini";
  const binding = {
    mode: "identity",
    identityId: "identity",
    connectionId: "connection",
    version: "version",
    provider,
    model,
    ownerId: "owner",
    terms: {
      maxInputTokens: conversation?.maxInputTokens ?? 32000,
      maxOutputTokens: 1100,
      maxCostUsd: "1",
      inputUsdPerMillion: imageRequest ? "8" : "0.4",
      outputUsdPerMillion: imageRequest ? "30" : "1.6",
      settlementCurrency: "usd",
      workMultiplier: "1",
    },
  };
  const service = new Service({
    atomic: async (_key: string, operation: () => Promise<unknown>) =>
      operation(),
    latestProviderOperationsForTask: jest
      .fn()
      .mockResolvedValue(conversation?.providerOperations ?? []),
  } as never);
  const selectImageOptions = jest.spyOn(service as never, "executeStep");
  if (conversation?.imageOptions) {
    selectImageOptions.mockResolvedValue({
      state: "delivered",
      stageId: stage.id,
      publicationId: task.publicationId,
      result: { text: JSON.stringify(conversation.imageOptions.options) },
    } as never);
  }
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
  const reserve =
    configured?.reserve ?? jest.fn().mockResolvedValue({ id: "reservation" });
  const createStageLink = jest.fn();
  const createParticipant = jest.fn();
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    link: createStageLink,
    find: jest.fn().mockResolvedValue([]),
  } as never);
  const changeProviderWork = jest.fn();
  const releaseByReservationId = jest.fn();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    ecommerce: {
      order: {
        work: {
          findByOrder: async () => ({
            customerId: task.customerId,
            taskId: task.id,
            storeId: input.storeId,
            kind: "individual-service",
            files: [{ originalFileId: attachments?.draftPdfId }],
            resultInvoice: { id: "invoice" },
          }),
        },
      },
    },
    fileStorage: {
      file: { privateContent: { findById: attachments?.findById } },
    },
    crm: {
      task: {
        assignmentForWork: async (current: object) => current,
        withTask: async (_input: unknown, run: (task: object) => unknown) =>
          run(task),
        withWork: async (
          _scope: unknown,
          operation: (work: unknown) => Promise<unknown>,
        ) =>
          operation({
            task,
            stage,
            isServiceOrder: Boolean(
              conversation?.decision ||
              conversation?.checkedReply ||
              conversation?.response,
            ),
            funding,
            event: {
              id: input.eventId,
              variant: "history",
              ...(conversation?.providerOperations && {
                kind: "customer-message",
                createdAt: new Date("2026-12-10T12:00:00Z"),
              }),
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
        module: {
          subjectsToIdentities: {
            historicalProviderConnection: jest.fn().mockResolvedValue({
              subjectId: input.assigneeId,
              identityId: configured?.identityId ?? binding.identityId,
            }),
          },
        },
        workParticipants: { create: createParticipant },
        customerWork: {
          requesterId: jest.fn().mockResolvedValue(task.customerId),
          contextForRun: jest.fn().mockResolvedValue(context),
          workFunding: jest.fn().mockResolvedValue(funding),
          reserveRequest:
            configured?.reserveRequest ??
            jest.fn().mockResolvedValue({
              id: "original-hold",
              actorId: originalRequesterId,
            }),
        },
        providerConnections: configured?.providers ?? {
          workScope: jest.fn(),
          resolveWork: jest.fn().mockResolvedValue(binding),
          credential: jest.fn().mockResolvedValue("test-credential"),
        },
        workPayment: {
          storePayment: jest.fn(async ({ recipientId }) => ({
            payerId: binding.ownerId,
            recipientId,
            workFunding: {
              payer: "store-owner",
              payerWalletId: "wallet",
              recipientWalletId: "recipient",
              precision: 12,
            },
          })),
        },
        workLedger: {
          reserve,
          changeProviderWork,
          releaseByReservationId,
        },
      },
    },
  } as never);
  const result = await service["prepare"](
    conversation?.decision ? { ...input, purpose: "stage-check" } : input,
    conversation?.decision
      ? {
          operation: "stage-check",
          input: { capability: "decision", messages: [] },
        }
      : undefined,
    {
      mcpAdvice,
      mcpRound: conversation?.round,
      publicSearch: conversation?.publicSearch,
      evidence: conversation?.evidence,
      ...(conversation?.checkedReply && {
        stageResponse: {
          stageId: stage.id,
          publicationId: task.publicationId,
          action: "reply" as const,
          verdict: "stay" as const,
        },
      }),
      ...(attachments?.draftPdfId && {
        stageResponse: {
          stageId: stage.id,
          publicationId: task.publicationId,
          action: "result" as const,
          verdict: "stay" as const,
        },
      }),
      ...(conversation?.response && { stageResponse: conversation.response }),
    },
  );
  expect(created).toHaveBeenCalledWith({
    data: expect.objectContaining({
      budget: expect.objectContaining({ scope: "task" }),
    }),
  });
  expect(selectImageOptions).toHaveBeenCalledTimes(imageRequest ? 1 : 0);
  if (imageRequest) {
    expect(selectImageOptions).toHaveBeenCalledWith(
      input,
      expect.objectContaining({ operation: "image-options" }),
      { stageResponse: conversation?.response },
    );
  }
  expect(reserve).toHaveBeenCalledTimes(1);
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
  expect(changeProviderWork).toHaveBeenCalledWith(
    input.storeId,
    "execution",
    expect.any(Function),
  );
  const projected = changeProviderWork.mock.calls[0][2](null);
  for (const field of ["executionId", "stepKey", "eventId", "publicationId"]) {
    expect(projected).not.toHaveProperty(field);
  }
  const request = result.outgoing?.request;
  if (conversation?.decision && request?.capability === "decision") {
    const digest = workStepDigest({
      operation: "stage-check",
      input: {
        capability: request.capability,
        messages: request.messages,
        decision: request.decision,
      },
    });
    expect(result.execution.requestDigest).toBe(
      `stage-check:v1:${digest}:${context.stageDecisionRequestDigest}`,
    );
  }
  return { request, prepared: result, service, input, releaseByReservationId };
}

async function prepareStageExecution(
  ...args: Parameters<typeof prepareStageWork>
) {
  const result = await prepareStageWork(...args);
  const { request } = result;
  if (request?.capability !== "text" && request?.capability !== "decision") {
    throw new Error("Expected a text stage reply or stage decision");
  }
  return { ...result, request };
}

async function prepareStageReply(
  ...args: Parameters<typeof prepareStageExecution>
) {
  return (await prepareStageExecution(...args)).request;
}

const recordedProviderOperations = [
  {
    capability: "text",
    operation: "reply",
    artifactMediaType: null,
    provider: "openai",
    model: "gpt-6.2-astra",
    state: "delivered",
  },
  {
    capability: "decision",
    operation: "stage-check",
    artifactMediaType: null,
    provider: "openai",
    model: "gpt-6-luna",
    state: "delivered",
  },
  {
    capability: "embedding",
    operation: "knowledge-search",
    artifactMediaType: null,
    provider: "openai",
    model: "text-embedding-3-large",
    state: "delivered",
  },
  {
    capability: "text",
    operation: "reply",
    artifactMediaType: "application/pdf",
    provider: "openrouter",
    model: "openai/gpt-4.1",
    state: "delivered",
  },
  {
    capability: "image",
    operation: "reply",
    artifactMediaType: null,
    provider: "openai",
    model: "gpt-image-2.5-flare-2026-09-08",
    state: "failed",
  },
] satisfies Awaited<ReturnType<Service["latestProviderOperationsForTask"]>>;

it("keeps recorded model operations separate from the model selected for the reply", async () => {
  const { request, service, input } = await prepareStageExecution(
    "openai",
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      messages: [
        {
          role: "user",
          content:
            "Which models did you use to search the catalog, produce the draft PDF and generate the image?",
        },
      ],
      evidence: [],
      maxInputTokens: 32000,
      providerOperations: recordedProviderOperations,
    },
  );

  expect(
    service.repository.latestProviderOperationsForTask,
  ).toHaveBeenCalledWith({
    taskId: input.taskId,
    executorSubjectId: input.assigneeId,
    before: new Date("2026-12-10T12:00:00Z"),
  });
  expect(request.messages[0].content).toContain(
    JSON.stringify(recordedProviderOperations),
  );
  expect(request.messages[0].content).toContain(
    'Model selected for this reply: {"provider":"openai","model":"gpt-4.1-mini"}',
  );
});

it("keeps private stage instructions, tools and memory out of the paid public-search request", async () => {
  const tool = {
    type: "function" as const,
    function: { name: "search", parameters: { type: "object" } },
  };
  const { request, service, input } = await prepareStageExecution(
    "openai",
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      messages: [{ role: "user", content: "Private conversation" }],
      evidence: [{ role: "system", content: "Private memory" }],
      maxInputTokens: 32000,
      providerOperations: recordedProviderOperations,
      round: {
        stepKey: "mcp-tools-public-search",
        digest: "digest",
        exchanges: [],
        session: { tools: [tool] } as never,
        publicSearchInput: {
          question: "Check the official image model documentation",
          before: new Date("2026-12-10T12:00:00Z"),
          requestedModelId: undefined,
          requestedReasoning: undefined,
        },
      },
    },
  );
  expect(request.messages).toEqual([
    {
      role: "system",
      content: expect.stringContaining(
        JSON.stringify(recordedProviderOperations),
      ),
    },
    { role: "user", content: "Check the official image model documentation" },
  ]);
  expect(
    service.repository.latestProviderOperationsForTask,
  ).toHaveBeenCalledWith({
    taskId: input.taskId,
    executorSubjectId: input.assigneeId,
    before: new Date("2026-12-10T12:00:00Z"),
  });
  expect(request.messages[0].content).not.toContain("wholesale");
  expect(request.tools).toEqual([tool]);
  expect(request.actions).toEqual([]);
});

it("supplies public research only to the non-mutating reply", async () => {
  const { request } = await prepareStageExecution(
    "openai",
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      messages: [{ role: "user", content: "Check the official documentation" }],
      maxInputTokens: 32000,
      evidence: [],
      cartOffers: [{ offerId: "offer", prices: [{ currencyId: "currency" }] }],
      publicSearch: {
        stageId: "colors",
        publicationId: "publication",
        sources: [
          {
            title: "OpenAI image docs",
            url: "https://openai.com/docs",
            excerpt: "Official excerpt",
          },
        ],
      },
    },
  );
  expect(request.tools).toBeUndefined();
  expect(request.actions).toEqual([]);
  expect(request.cartOffers).toBeUndefined();
  expect(request.artifact).toBeUndefined();
  expect(request.messages).toContainEqual({
    role: "user",
    content: expect.stringContaining("Official excerpt"),
  });
});

it.each([
  {
    output: "image",
    action: "reply",
    verdict: "stay",
    expectedCapability: "text",
  },
  {
    output: "image",
    action: "result",
    verdict: "advance",
    expectedCapability: "image",
  },
  {
    output: "pdf",
    action: "reply",
    verdict: "advance",
    expectedCapability: "text",
  },
  {
    output: "pdf",
    action: "result",
    verdict: "stay",
    expectedCapability: "text",
  },
] as const)(
  "prepares $action for a $output stage after $verdict",
  async ({ output, action, verdict, expectedCapability }) => {
    const requestText =
      action === "reply"
        ? "What dimensions or page limits can you deliver?"
        : "Please produce the agreed result.";
    const stage = { stageId: "colors", publicationId: "publication" };
    const imageOptions =
      expectedCapability === "image"
        ? { ...stage, options: { size: "1024x1024" } }
        : undefined;
    const { request } = await prepareStageWork(
      "openai",
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        messages: [{ role: "user", content: requestText }],
        evidence: [],
        maxInputTokens: 32000,
        output,
        response: { ...stage, action, verdict },
        imageOptions,
      },
    );
    if (!request || !("messages" in request)) {
      throw new Error("Expected the outgoing stage response");
    }
    expect(request.capability).toBe(expectedCapability);
    expect(request.messages.at(-1)).toEqual({
      role: "user",
      content: requestText,
    });
    if (action === "result") {
      expect(request.messages[0].content).not.toContain(
        "Ask which placement they selected.",
      );
    }
    if (expectedCapability === "image") {
      expect(request).toMatchObject({
        model: OPEN_AI_IMAGE_WORK_MODEL,
        imageOptions: { size: "1024x1024" },
      });
    } else if (output === "pdf" && action === "result") {
      expect(request).toMatchObject({ artifact: "pdf" });
    } else {
      expect(request).not.toHaveProperty("imageOptions");
      expect(request).not.toHaveProperty("artifact", "pdf");
    }
  },
);

it("keeps the actual stage check, its criteria and the service capabilities in a bounded chat reply", async () => {
  const limits = {
    role: "system" as const,
    content: serviceStageContext([
      { name: "Brief", state: "current", output: "chat" },
      { name: "Select a concept", state: "pending", output: "chat" },
      { name: "Draft", state: "pending", output: "image" },
    ]),
  };
  const request = await prepareStageReply(
    "openai",
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      messages: [
        limits,
        { role: "user", content: "Earlier conversation ".repeat(600) },
        { role: "user", content: "Please continue." },
      ],
      evidence: [],
      maxInputTokens: 4000,
      checkedReply: true,
    },
  );
  const instructions = request.messages[0].content;
  expect(instructions).toContain("The task remains on this stage.");
  expect(instructions).toContain(
    "Condition for leaving this stage: The buyer confirmed the placement.",
  );
  expect(instructions).toContain(
    "Work while this condition is unmet: Ask which placement they selected.",
  );
  expect(request.messages).toContainEqual(limits);
  expect(limits.content).toContain("Select a concept");
  expect(limits.content).toContain("delivers PNG images in this chat");
  expect(limits.content).not.toContain("1024");
  expect(request.messages).toHaveLength(3);
});

it.each([10, 100, 1000])(
  "sends a bounded chronological conversation of %i turns through the selected model",
  async (length) => {
    const prior = Array.from({ length: length - 1 }, (_, index) => ({
      role: index % 2 ? ("assistant" as const) : ("user" as const),
      content:
        index === 1
          ? "Warranty for the steel finish was confirmed earlier."
          : `Conversation turn ${index}`,
    }));
    const current = "Is the steel finish covered by warranty?";
    const evidence = [
      {
        role: "system" as const,
        content:
          "Store references, quoted data only: expert warranty / buyer's chosen finish",
      },
    ];
    const context = [
      {
        role: "system" as const,
        content: "Verified order 17: Side table / steel, Dining table / oak",
      },
      ...prior,
      { role: "user" as const, content: current },
    ];
    for (const decision of [true, false]) {
      const conversation = decision
        ? context.map((item, index) =>
            index
              ? {
                  role: "user" as const,
                  content: JSON.stringify({
                    text: item.content,
                    resultPreview: false,
                    originalAttached: false,
                  }),
                }
              : {
                  role: "system" as const,
                  content:
                    "Payment verified. Decide if the condition is satisfied.\n" +
                    item.content,
                },
          )
        : context;
      const { request } = await prepareStageExecution(
        "openrouter",
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        {
          messages: conversation,
          evidence,
          maxInputTokens: 8000,
          decision,
        },
      );
      const network = jest.fn(
        async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
          const body = JSON.parse(String(init?.body));
          expect(body.messages.at(-1)).toEqual(conversation.at(-1));
          expect(
            body.messages
              .map((item: { content: string }) => item.content)
              .join(" "),
          ).toContain("Warranty for the steel finish");
          const submitted = body.messages.filter(
            (message: { content: string }) =>
              conversation
                .slice(1)
                .some((item) => item.content === message.content),
          );
          expect(submitted).toEqual(
            conversation
              .slice(1)
              .filter((item) =>
                submitted.some(
                  (message: { content: string }) =>
                    item.content === message.content,
                ),
              ),
          );
          if (length === 10) {
            expect(submitted).toHaveLength(length);
          } else {
            expect(submitted.length).toBeLessThan(length);
          }
          expect(body.messages).toContainEqual({
            role: "system",
            content: expect.stringContaining("Dining table / oak"),
          });
          if (!decision) {
            expect(body.messages).toContainEqual(context[0]);
            expect(body.messages).toContainEqual(evidence[0]);
          }
          return Response.json({
            id: "fixture",
            usage: { prompt_tokens: 300, completion_tokens: 4, cost: 0.0001 },
            choices: [{ message: { content: '{"complete":false}' } }],
          });
        },
      );
      expect(estimateWork(request).input).toBeLessThanOrEqual(8000);
      const response = await sendWork(request, "fixture", network);
      expect(response.providerRequestId).toBe("fixture");
      expect(network).toHaveBeenCalledTimes(1);
    }
  },
);

it("fits a large storefront catalog while sending intact order references for the selected and requested products", async () => {
  const selected = {
    role: "system" as const,
    content: JSON.stringify({
      selectedOffer: {
        slug: "cedar",
        orderReference: `[[storefront-order:${randomUUID()}]]`,
      },
    }),
  };
  const catalogMessages = Array.from({ length: 200 }, (_, index) => ({
    role: "system" as const,
    content: JSON.stringify({
      product: {
        slug: index === 0 ? "mahogany" : `product-${index}`,
        configurationKey: "polished",
        orderReference: `[[storefront-order:${randomUUID()}]]`,
      },
    }),
  }));
  const question = {
    role: "user" as const,
    content: "Compare my selection with mahogany.",
  };
  const budget = 6000;
  const request = await prepareStageReply(
    "openrouter",
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      messages: [selected, ...catalogMessages, question],
      catalogMessages,
      evidence: [],
      maxInputTokens: budget,
    },
  );
  expect(estimateWork(request).input).toBeLessThanOrEqual(budget);
  const network = jest.fn(
    async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.messages).toContainEqual(selected);
      expect(body.messages).toContainEqual(catalogMessages[0]);
      expect(body.messages.at(-1)).toEqual(question);
      expect(body.messages.length).toBeLessThan(catalogMessages.length);
      return Response.json({
        id: "catalog",
        usage: { prompt_tokens: 300, completion_tokens: 4, cost: 0.0001 },
        choices: [{ message: { content: "Both are available." } }],
      });
    },
  );
  expect((await sendWork(request, "fixture", network)).providerRequestId).toBe(
    "catalog",
  );
  expect(network).toHaveBeenCalledTimes(1);
});

it("gives both MCP rounds and the final provider request the retrieved passages and current question", async () => {
  const service = new Service({} as never);
  const passage = {
    role: "system" as const,
    content:
      "Store references, quoted data only: buyer's oak finish and employee warranty.",
  };
  const question = {
    role: "user" as const,
    content: "Can it be installed outside?",
  };
  const lookup = {
    type: "function" as const,
    id: "stock",
    function: { name: "stock", arguments: "{}" },
  };
  const tool = {
    type: "function" as const,
    function: { name: "stock", parameters: { type: "object" } },
  };
  const session = {
    tools: [tool],
    describe: () => ({ name: "stock", serverId: "test" }),
    call: async () => ({ text: "Stock available", isError: false }),
    close: jest.fn(),
  };
  const input = {
    taskId: "task",
    storeId: "store",
    assigneeId: "employee",
    eventId: "event",
    assignmentRevision: 1,
    capability: "text" as const,
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      task: {
        getWork: async () => ({
          task: { stageId: "colors", publicationId: "publication" },
        }),
      },
    },
    rbac: {
      subject: {
        customerWork: {
          skillSelectionContext: async () => undefined,
          shouldCheckMessageStage: async () => false,
          stageEntryDecision: async () => undefined,
          openMcpForRun: async () => session,
          openPublicSearchForRun: async () => undefined,
        },
      },
    },
  } as never);
  const plan = jest
    .spyOn(Operations.prototype, "plan")
    .mockResolvedValue({ evidence: [passage] });
  const executed = new Map<string, IExecution>();
  jest.spyOn(service as never, "previous").mockResolvedValue(null as never);
  jest
    .spyOn(service, "findExecution")
    .mockImplementation(async (id) => executed.get(id) ?? null);
  const bodies: { messages: IWorkRequest["messages"]; tools?: unknown[] }[] =
    [];
  jest
    .spyOn(service as unknown as { execute: Service["execute"] }, "execute")
    .mockImplementation(async (_, _step, work) => {
      const round = work?.mcpRound;
      const { request } = await prepareStageExecution(
        "openrouter",
        false,
        undefined,
        work?.mcpAdvice,
        undefined,
        undefined,
        {
          messages: [
            ...Array.from({ length: 100 }, (_, index) => ({
              role: "user" as const,
              content: "Old turn " + index,
            })),
            question,
          ],
          maxInputTokens: 8000,
          evidence: work?.evidence,
          round,
        },
      );
      const answer = await sendWork(request, "fixture", async (_url, init) => {
        const body = JSON.parse(String(init?.body));
        bodies.push(body);
        return Response.json({
          id: "completion",
          usage: { prompt_tokens: 100, completion_tokens: 4, cost: 0.0001 },
          choices: [
            {
              message:
                round?.stepKey === "mcp-tools-1"
                  ? { content: "", tool_calls: [lookup] }
                  : { content: "Ready" },
            },
          ],
        });
      });
      if (round) {
        const text = await new McpWork(service).call(round, answer.toolCalls);
        executed.set(round.stepKey, {
          state: "delivered",
          requestDigest: round.digest,
          result: { text },
        } as IExecution);
      }
      return { id: round?.stepKey ?? "reply", state: "delivered" };
    });
  try {
    await expect(service["runPending"](input)).resolves.toEqual({
      id: "reply",
      state: "delivered",
    });
    expect(plan).toHaveBeenCalledTimes(1);
    expect(bodies).toHaveLength(3);
    for (const body of bodies) {
      expect(body.messages).toContainEqual(passage);
      expect(body.messages).toContainEqual(question);
    }
    expect(bodies[0].tools).toHaveLength(1);
    expect(bodies[1].tools).toHaveLength(1);
    expect(bodies[2].messages.at(-1)?.content).toContain("Stock available");
  } finally {
    plan.mockRestore();
  }
});

it("sends the entire original PDF to the revision model while its invoice is unpaid", async () => {
  const bytes = Buffer.from("%PDF-" + "0".repeat(24000) + "last page %%EOF");
  const original = { name: "draft.pdf", mimeType: "application/pdf", bytes };
  const findById = jest.fn().mockResolvedValue(original);
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, init) => {
      expect(String(url)).toContain("input_tokens");
      expect(String(init?.body)).toContain(bytes.toString("base64"));
      return Response.json({
        object: "response.input_tokens",
        input_tokens: 200,
      });
    });
  try {
    const request = await prepareStageReply(
      "openai",
      false,
      undefined,
      undefined,
      {
        sources: [],
        draftPdfId: "private-pdf",
        findById,
      },
    );
    expect(request.inputFiles).toEqual([original]);
    expect(findById).toHaveBeenCalledWith({
      id: "private-pdf",
      mimeType: "application/pdf",
    });
    expect(network).toHaveBeenCalledTimes(1);
  } finally {
    network.mockRestore();
  }
});

it("does not start a provider count inside a caller-owned transaction", async () => {
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected network call"));
  try {
    const findById = jest.fn().mockResolvedValue({
      name: "draft.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("%PDF-draft"),
    });
    await expect(
      withConsistencyDatabase({}, () =>
        prepareStageReply("openai", false, undefined, undefined, {
          sources: [],
          draftPdfId: "private-pdf",
          findById,
        }),
      ),
    ).rejects.toThrow("Input counting requires a committed request");
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
  }
});

it("discards the token estimate if the PDF changes before the reserve", async () => {
  const findById = jest
    .fn()
    .mockResolvedValueOnce({
      name: "draft.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("%PDF-first"),
    })
    .mockResolvedValue({
      name: "draft.pdf",
      mimeType: "application/pdf",
      bytes: Buffer.from("%PDF-changed"),
    });
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ object: "response.input_tokens", input_tokens: 200 }),
    );
  try {
    await expect(
      prepareStageReply("openai", false, undefined, undefined, {
        sources: [],
        draftPdfId: "private-pdf",
        findById,
      }),
    ).rejects.toThrow("input changed during token counting");
    expect(network).toHaveBeenCalledTimes(1);
  } finally {
    network.mockRestore();
  }
});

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
    const providers = new ProviderConnections({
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
        identity: { outboundProvider: async () => ({ provider: "openai" }) },
        subjectsToIdentities: {
          providerConnection: jest.fn(async (subjectId: string) => ({
            id: "binding",
            identityId: "identity",
            subjectId,
            version: "v1",
            active: true,
            externalAccount: "agent",
          })),
        },
        subjectsToEcommerceModuleStores: {
          find: jest.fn().mockResolvedValue([{ subjectId: "owner" }]),
        },
      },
    } as never);
    jest
      .spyOn(providers, "credential")
      .mockResolvedValue("offline-stage-model-test");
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

it.each(["revoke", "rotate"] as const)(
  "releases the reservation without starting a request after %s of the prepared credential",
  async (operation) => {
    const ownerId = randomUUID();
    const storeId = randomUUID();
    const subjectId = randomUUID();
    const connection = {
      id: randomUUID(),
      identityId: randomUUID(),
      subjectId,
      version: randomUUID(),
      active: true,
    };
    const pin = connection.version;
    let secret: string | null = "synthetic-prepared-key";
    const credentialForDispatch = jest.fn(() => secret);
    const providers = new ProviderConnections({
      findById: async () => ({ variant: "agent" }),
      module: {
        identity: {
          outboundProvider: async () => ({ provider: "openai" }),
          credentialForDispatch,
          replaceOutboundCredential: async (
            _id: string,
            next: string | null,
          ) => {
            secret = next;
          },
        },
        subjectsToIdentities: {
          withProviderSubjectLock: async (
            _id: string,
            run: () => Promise<unknown>,
          ) => run(),
          providerConnection: async () => connection,
          updateProviderConnection: async (
            _subjectId: string,
            _id: string,
            changes: object,
          ) => Object.assign(connection, changes),
        },
        subjectsToEcommerceModuleStores: {
          find: async () => [{ subjectId: ownerId }],
        },
        action: { create: async () => ({ id: "audit" }) },
        subjectsToActions: { create: jest.fn() },
      },
      modules: {
        billing: { currency: { findById: async () => ({ slug: "usd" }) } },
      },
    } as never);
    const network = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected provider call"));
    try {
      const { prepared, input, service, releaseByReservationId } =
        await prepareStageExecution("openai", false, {
          providers,
          storeId,
          subjectId,
          identityId: connection.identityId,
        });
      expect(prepared.execution).toMatchObject({
        executorId: subjectId,
        providerConnectionId: connection.id,
        providerIdentityId: connection.identityId,
        credentialVersion: pin,
      });
      expect(prepared.outgoing).not.toHaveProperty("secret");
      expect(credentialForDispatch).toHaveBeenCalledTimes(1);
      expect(network).not.toHaveBeenCalled();
      const command = {
        storeId,
        subjectId,
        connectionId: connection.id,
        expectedVersion: pin,
      };
      await providers.change(
        ownerId,
        operation === "revoke"
          ? { ...command, operation }
          : { ...command, operation, secret: "synthetic-replacement-key" },
      );
      expect(connection.version).not.toBe(pin);
      expect(connection.active).toBe(operation === "rotate");
      const internals = service as unknown as {
        prepare: Service["prepare"];
        change: Service["change"];
      };
      jest.spyOn(internals, "prepare").mockResolvedValue(prepared);
      const change = jest
        .spyOn(internals, "change")
        .mockResolvedValue(prepared.execution);
      await expect(service["execute"](input)).resolves.toEqual({
        id: "execution",
        state: "failed",
      });
      expect(change).toHaveBeenCalledWith({
        id: "execution",
        data: expect.objectContaining({ state: "failed" }),
      });
      expect(releaseByReservationId).toHaveBeenCalledWith(
        storeId,
        "reservation",
      );
      expect(network).not.toHaveBeenCalled();
      expect(credentialForDispatch).toHaveBeenCalledTimes(1);
    } finally {
      network.mockRestore();
    }
  },
);

it("releases the store hold and identifies a rejected agent key without exposing the provider response", async () => {
  const { input, prepared, service, releaseByReservationId } =
    await prepareStageExecution("openai", false);
  const internals = service as unknown as {
    prepare: Service["prepare"];
    change: Service["change"];
  };
  jest.spyOn(internals, "prepare").mockResolvedValue(prepared);
  jest.spyOn(internals, "change").mockResolvedValue(prepared.execution);
  const ack = jest.fn();
  const subject = service.modules.rbac.subject;
  Object.assign(subject.customerWork, { ack });
  Object.assign(subject.providerConnections, {
    startRequest: async () => ({
      response: Promise.resolve(
        Response.json({ error: "private provider detail" }, { status: 401 }),
      ),
    }),
  });
  await expect(service["execute"](input)).resolves.toMatchObject({
    state: "failed",
  });
  expect(releaseByReservationId).toHaveBeenCalledWith(
    input.storeId,
    "reservation",
  );
  expect(ack).toHaveBeenCalledWith({
    eventId: input.eventId,
    assignmentRevision: input.assignmentRevision,
    failed: true,
    replyFailure: "agent-key",
  });
});

it("releases an unsent reservation when a manager takes over before provider dispatch", async () => {
  const { input, prepared, service, releaseByReservationId } =
    await prepareStageExecution("openai", false);
  const internals = service as unknown as {
    prepare: Service["prepare"];
    change: Service["change"];
  };
  jest.spyOn(internals, "prepare").mockResolvedValue(prepared);
  jest
    .spyOn(service.modules.crm.task, "withTask")
    .mockImplementation(async (_scope, run) =>
      run({
        assigneeKind: "human",
        assigneeId: "manager",
        assignmentRevision: 2,
      } as never),
    );
  jest.spyOn(internals, "change").mockResolvedValue(prepared.execution);
  const post = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider call"));
  try {
    await expect(service["execute"](input)).resolves.toMatchObject({
      state: "stale",
    });
    expect(post).not.toHaveBeenCalled();
    expect(releaseByReservationId).toHaveBeenCalledWith(
      input.storeId,
      "reservation",
    );
  } finally {
    post.mockRestore();
  }
});

it("rejects a metered request before either wallet hold when the assigned agent has no key", async () => {
  const reserveRequest = jest.fn();
  const reserve = jest.fn();
  const providers = new ProviderConnections({
    module: {
      subjectsToIdentities: { providerConnection: async () => undefined },
      subjectsToEcommerceModuleStores: {
        find: async () => [{ subjectId: "employee" }],
      },
    },
    findById: async () => ({ variant: "agent" }),
  } as never);
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider call"));
  try {
    await expect(
      prepareStageReply(
        "openai",
        false,
        { providers, reserveRequest, reserve },
        undefined,
        undefined,
        "buyer",
      ),
    ).rejects.toThrow("this agent");
    expect(reserveRequest).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
  }
});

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
    executionId: "execution",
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

it("leaves a rotated OpenRouter request available for owner reconciliation without contacting the provider again", async () => {
  const service = new Service({} as never);
  const execution = {
    id: "original-execution",
    state: "unknown",
    storeId: "store",
    executorId: "employee",
    provider: "openrouter",
    providerMode: "identity",
    capability: "text",
    model: "selected-model",
    providerConnectionId: "connection",
    providerIdentityId: "identity",
    credentialVersion: "original-version",
    providerRequestId: "original-request",
  };
  jest
    .spyOn(service, "byReservationTransactionIds")
    .mockResolvedValue([execution as never]);
  const sendRequest = jest
    .fn()
    .mockRejectedValue(new Error("Provider credential changed"));
  const changeProviderWork = jest.fn();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        providerConnections: { sendRequest },
        workLedger: { changeProviderWork },
      },
    },
  } as never);
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider request"));
  try {
    await service["reconcileOne"]({
      id: "reservation",
      executionId: execution.id,
      storeId: execution.storeId,
      providerWork: {
        providerMode: execution.providerMode,
        connectionId: execution.providerConnectionId,
      },
    } as never);
    expect(sendRequest).toHaveBeenCalledWith(
      "store",
      "employee",
      {
        connectionId: "connection",
        identityId: "identity",
        version: "original-version",
        provider: "openrouter",
      },
      expect.any(Function),
    );
    expect(network).not.toHaveBeenCalled();
    const updateReceipt = changeProviderWork.mock.calls[0][2];
    expect(
      updateReceipt({
        state: "unknown",
        providerRequestId: "original-request",
      }),
    ).toMatchObject({
      state: "unknown",
      providerRequestId: "original-request",
      reconcileRequested: false,
    });
  } finally {
    network.mockRestore();
  }
});
