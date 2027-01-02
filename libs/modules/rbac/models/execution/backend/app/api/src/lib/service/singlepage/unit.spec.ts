/**
 * BDD Suite: paid operations in an assigned service or worker conversation.
 * Given: a verified task assignment and a published stage with a configured output.
 * When: a provider operation runs or a recorded execution resumes.
 * Then: the worker applies the result to that assignment and funds only the selected operations.
 */
import { randomUUID } from "node:crypto";
import { withConsistencyDatabase } from "@sps/shared-backend-api";
import { Service, type IExecution } from "./index";
import { DirectKnowledge } from "../startup/direct-knowledge";
import { StageDecisions } from "./stage-decisions";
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
import { Service as CustomerWork } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work";
import { Operations, workStepDigest, type IWorkPlan } from "./operations";
import { McpWork, type IMcpAdvice } from "./mcp";

describe("direct employee knowledge", () => {
  const request = "Rédige un article sur le modèle M13.";
  const messages = [{ role: "user" as const, content: request }];
  const facts = [
    { id: "personal", version: "a", text: "M13: ash frame." },
    { id: "unrelated", version: "b", text: "K27: unpublished cover." },
    { id: "catalog", version: "c", text: "M13: 450 mm." },
    { id: "catalog", version: "c", text: "M13: 6 kg." },
  ];
  const knowledge = {
    personalSourceIds: ["personal"],
    search: async () => facts,
    validate: async (selected: typeof facts) => selected,
  };
  it("uses only the selected passages, preserving the private label and one version per source", async () => {
    const service = new DirectKnowledge(async ({ decision }) =>
      decision.name === "employee_knowledge_query" ? "current" : "use_1_3_4",
    );
    const result = await service.prepare(knowledge, messages, request);
    expect(result.sourceVersions).toEqual([
      { id: "personal", version: "a" },
      { id: "catalog", version: "c" },
    ]);
    expect(result.content).toContain("private manager note");
    expect(result.content).toContain("ash frame");
    expect(result.content).toContain("450 mm");
    expect(result.content).toContain("6 kg");
    expect(result.content).not.toContain("K27");
  });
  it.each([undefined, "use_5", "none"])(
    "withholds unverified personal data on review outcome %s",
    async (review) => {
      const service = new DirectKnowledge(async ({ decision }) =>
        decision.name === "employee_knowledge_query" ? "current" : review,
      );
      const result = await service.prepare(knowledge, messages, request);
      expect(result.sourceVersions).toEqual([]);
      expect(result.content).not.toContain("ash frame");
    },
  );
  it("drops a withdrawn source between review and dispatch", async () => {
    const service = new DirectKnowledge(async ({ decision }) =>
      decision.name === "employee_knowledge_query" ? "current" : "use_1_3",
    );
    const result = await service.prepare(
      {
        ...knowledge,
        validate: async (selected) =>
          selected.filter((item) => item.id !== "personal"),
      },
      messages,
      request,
    );
    expect(result.sourceVersions).toEqual([{ id: "catalog", version: "c" }]);
    expect(result.content).not.toContain("ash frame");
    expect(result.content).toContain("450 mm");
  });
  it("does not embed chat text when no decision is available", async () => {
    const search = jest.fn().mockResolvedValue(facts);
    const result = await new DirectKnowledge(async () => undefined).prepare(
      { ...knowledge, search },
      messages,
      request,
    );
    expect(search).not.toHaveBeenCalled();
    expect(result.sourceVersions).toEqual([]);
    expect(result.content).toContain("could not be verified");
  });
});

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
  { text: '{"complete":true}', expected: "advance" },
  {
    text: JSON.stringify({ refusalMessageId: refusedMessageId }),
    expected: "reject",
  },
  { text: '{"complete":false}', expected: "reply" },
  { text: "not a decision", expected: "reply" },
  { text: '{"route":"stay"}', expected: "check-only" },
  { text: "", expected: "check-only", checkOnly: true },
  {
    text: '{"route":"stay_result"}',
    expected: "reply",
    providerAnswer: {
      type: "choice" as const,
      name: "stage_progress",
      choice: "stay_reply",
    },
  },
  { text: '{"route":"complete"}', expected: "advance" },
])(
  "evaluates the incoming message before replying: $expected ($text)",
  async ({ text, expected, checkOnly, providerAnswer }) => {
    const service = new Service({
      atomic: async (_key: string, operation: () => Promise<unknown>) =>
        operation(),
    } as never);
    const input = {
      storeId: randomUUID(),
      taskId: randomUUID(),
      assigneeId: randomUUID(),
      assignmentRevision: 1,
      eventId: refusedMessageId,
      messageId: refusedMessageId,
      capability: "text" as const,
    };
    const task = {
      id: input.taskId,
      storeId: input.storeId,
      customerId: randomUUID(),
      assigneeId: input.assigneeId,
      assigneeKind: "ai",
      assignmentRevision: input.assignmentRevision,
      publicationId: null,
      stageId: "draft",
      revision: 1,
      status: "active",
      openingKey: "customer-work",
    };
    const stage = { id: task.stageId, output: "chat", actions: [] };
    const event = {
      id: input.eventId,
      messageId: input.messageId,
      taskId: task.id,
      kind: "customer-message",
      pending: true,
      detail: { messageId: input.messageId },
    };
    const stageState = {
      id: randomUUID(),
      taskId: task.id,
      variant: "current",
      detail: { stageId: stage.id },
    };
    const providerResult = {
      providerRequestId: "provider-request",
      usage: {
        inputTokens: 1,
        outputTokens: 1,
        usd: "0",
        basis: "provider" as const,
      },
    };
    // Resume settled provider work through the normal dispatch path.
    const verdict = {
      id: "verdict",
      state: "settled",
      capability: "decision",
      stepKey: "stage-check",
      assignmentRevision: input.assignmentRevision,
      publicationId: task.publicationId,
      maximum: "0",
      requestDigest: "a".repeat(64),
      result: { ...providerResult, text, decisionAnswer: providerAnswer },
    } as IExecution;
    const reply = {
      ...verdict,
      id: "reply",
      capability: "text",
      stepKey: "reply",
      result: { ...providerResult, text: "Here is the requested draft." },
      sourceVersions: [],
    } as IExecution;
    const executions = [verdict, reply];
    jest.spyOn(service, "find").mockImplementation(async (props) =>
      executions.filter((row) =>
        props?.params?.filters?.and.every(({ column, method, value }) => {
          const field = row[column as keyof IExecution];
          if (method === "eq") return field === value;
          return (
            method === "inArray" &&
            Array.isArray(value) &&
            value.some((entry) => entry === field)
          );
        }),
      ),
    );
    jest
      .spyOn(service, "findById")
      .mockImplementation(
        async ({ id }) => executions.find((row) => row.id === id) ?? null,
      );
    jest.spyOn(service, "update").mockImplementation(async ({ id, data }) =>
      Object.assign(
        executions.find((row) => row.id === id)!,
        data,
      ),
    );
    jest.spyOn(service, "messageLinks", "get").mockReturnValue({
      forSource: async () => executions.map(({ id }) => ({ executionId: id })),
      find: async () => [
        { variant: "input", socialModuleMessageId: input.messageId },
      ],
    } as never);
    jest.spyOn(service, "stageLinks", "get").mockReturnValue({
      find: async () => [
        { variant: "origin-stage", crmModuleTaskStageId: stageState.id },
      ],
    } as never);
    const decisions: { taskId: string; stageId: string; decision: string }[] =
      [];
    const linkedStages: {
      executionId: string;
      crmModuleTaskStageId: string;
    }[] = [];
    const readBy = new Set<string>();
    const applyStageDecision = async ({
      taskId,
      stageId,
      decision,
    }: (typeof decisions)[number]) => {
      decisions.push({ taskId, stageId, decision });
      task.status = "closed";
      stageState.variant = "closed";
      return { applied: true, task };
    };
    const linkStage = async (item: (typeof linkedStages)[number]) => {
      linkedStages.push(item);
    };
    const markRead = async ({
      messageId,
      profileId,
    }: {
      messageId: string;
      profileId: string;
    }) => {
      if (messageId === input.messageId) readBy.add(profileId);
    };
    const work = { task, stage, isServiceOrder: true, stageStates: {} };
    const crm = {
      task: {
        withTask: (_: unknown, run: (value: typeof task) => unknown) =>
          run(task),
        assignmentForWork: async () => task,
        get: async () => task,
        getWork: async () => work,
        withWork: (_: unknown, run: (value: typeof work) => unknown) =>
          run(work),
        getFunnel: async () => ({
          definition: { stages: [stage] },
          revision: 1,
        }),
        applyStageDecision,
      },
      tasksToStages: {
        findByIdEvent: async () => stageState,
        stateForTask: async () => stageState,
      },
    };
    const customerWork = new CustomerWork({
      modules: { crm, social: { profilesToMessages: { markRead } } },
      executionStages: { link: linkStage },
    } as never);
    const replies: { eventId: string; executionId: string; text: string }[] =
      [];
    const acknowledgments: {
      eventId: string;
      messageId: string;
      failed: boolean;
    }[] = [];
    Object.assign(customerWork, {
      requireInputEvent: async () => event,
      shouldCheckMessageStage: async () =>
        checkOnly ? "check-only" : "with-reply",
      stageEntryContinuation: async () => undefined,
      prepareReply: async () => undefined,
      deliverReply: async ({
        eventId,
        executionId,
        text,
      }: (typeof replies)[number]) => {
        replies.push({ eventId, executionId, text });
      },
      ack: async (item: (typeof acknowledgments)[number]) => {
        acknowledgments.push(item);
        return true;
      },
      requesterId: async () => task.customerId,
      replyChannel: async () => ({ chatId: "chat", threadId: "thread" }),
      messages: async () => [
        {
          profileId: "buyer",
          message: { id: input.messageId, description: "Customer input" },
        },
      ],
      customerProfiles: async () => new Set(["buyer"]),
      assignedAgentProfile: async () => ({ id: "agent" }),
    });
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm,
      ecommerce: {
        storesToCrmModuleFunnels: {
          taskScopes: async () => [{ storeId: input.storeId }],
        },
      },
      rbac: {
        subject: {
          customerWork,
          workParticipants: {
            find: async () => [
              { variant: "requester", subjectId: task.customerId },
              { variant: "executor", subjectId: input.assigneeId },
            ],
          },
        },
      },
    } as never);
    const result = await service.dispatch(input);
    const transitioned = expected === "advance" || expected === "reject";
    expect(task.status).toBe(transitioned ? "closed" : "active");
    expect(decisions).toEqual(
      transitioned
        ? [{ taskId: task.id, stageId: stage.id, decision: expected }]
        : [],
    );
    expect(linkedStages).toEqual(
      transitioned
        ? [{ executionId: verdict.id, crmModuleTaskStageId: stageState.id }]
        : [],
    );
    expect([...readBy]).toEqual(transitioned ? ["agent"] : []);
    expect(replies).toEqual(
      expected === "reply"
        ? [
            {
              eventId: input.eventId,
              executionId: reply.id,
              text: "Here is the requested draft.",
            },
          ]
        : [],
    );
    expect(acknowledgments).toEqual([
      { eventId: input.eventId, messageId: input.messageId, failed: false },
    ]);
    expect(verdict.state).toBe("delivered");
    expect(reply.state).toBe(expected === "reply" ? "delivered" : "settled");
    expect(result).toEqual({
      id: expected === "reply" ? reply.id : verdict.id,
      state: "delivered",
    });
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
  "returns one billable stage decision and the selected customer response for $text",
  async ({ text, action, verdict }) => {
    const service = new Service({} as never);
    const input = {
      taskId: randomUUID(),
      storeId: randomUUID(),
      assigneeId: randomUUID(),
      messageId: randomUUID(),
      eventId: randomUUID(),
      assignmentRevision: 1,
      capability: "text" as const,
    };
    const accepted: string[] = [];
    const requests: string[] = [];
    const stale: string[] = [];
    const decision = {
      id: randomUUID(),
      state: "delivered",
      stageId: "draft",
      publicationId: null,
      result: { text },
    } as IExecution;
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            shouldCheckMessageStage: async () => "with-reply",
            completeStageCheck: async (_: unknown, id: string) => {
              accepted.push(id);
              return false;
            },
          },
        },
      },
    } as never);
    const route = await new StageDecisions(service).route(
      input,
      async ({ eventId }) => {
        requests.push(eventId);
        return decision;
      },
      async (id) => {
        stale.push(id);
      },
    );
    expect(requests).toEqual([input.eventId]);
    expect(accepted).toEqual([decision.id]);
    expect(stale).toEqual([]);
    expect(route).toEqual({
      input,
      stageResponse: {
        stageId: decision.stageId,
        publicationId: null,
        action,
        verdict,
      },
    });
  },
);

it("finishes a billed stage decision when the provider declined to choose", async () => {
  const service = new Service({
    atomic: (_: string, operation: () => Promise<unknown>) => operation(),
  } as never);
  const refusal = {
    text: "",
    decisionAnswer: { type: "refusal", name: "stage_progress" },
    usage: { inputTokens: 10, outputTokens: 1, usd: "0.01", basis: "provider" },
  } as const;
  const check = {
    id: randomUUID(),
    stepKey: "stage-check",
    state: "settled",
    providerMode: "server",
    maximum: "1",
    terms: { settlementCurrency: "usd" },
    result: refusal,
  } as IExecution;
  jest.spyOn(service, "find").mockResolvedValue([check]);
  jest.spyOn(service, "findById").mockResolvedValue(check);
  jest
    .spyOn(service, "update")
    .mockImplementation(async ({ data }) => Object.assign(check, data));
  jest.spyOn(service, "transactionLinks", "get").mockReturnValue({
    find: async () => [
      {
        executionId: check.id,
        billingModuleTransactionId: "reservation",
        variant: "reservation",
      },
    ],
  } as never);
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: async () => [
      { variant: "origin-stage", crmModuleTaskStageId: "stage-state" },
      { variant: "event", crmModuleTaskStageId: "event" },
    ],
  } as never);
  let receipt: unknown;
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: {
        findByIdEvent: async () => ({
          taskId: "task",
          variant: "current",
          detail: { stageId: "draft" },
        }),
      },
    },
    ecommerce: {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: "store" }],
      },
    },
    rbac: {
      subject: {
        workParticipants: {
          find: async () => [
            { variant: "requester", subjectId: "customer" },
            { variant: "executor", subjectId: "worker" },
          ],
        },
        workLedger: {
          pendingReconciliations: async () => [
            {
              id: "reservation",
              executionId: check.id,
              storeId: "store",
              providerWork: { providerMode: "server" },
            },
          ],
          changeProviderWork: async (
            _storeId: string,
            _executionId: string,
            update: (previous: undefined) => unknown,
          ) => {
            receipt = update(undefined);
          },
        },
      },
    },
  } as never);
  await service.reconcile();
  expect(check).toMatchObject({
    state: "delivered",
    result: {
      text: "",
      decisionAnswer: { type: "refusal", name: "stage_progress" },
    },
  });
  expect(receipt).toMatchObject({ state: "delivered", usd: "0.01" });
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
    capability: "decision",
    stepKey: "stage-check",
    assignmentRevision: input.assignmentRevision,
    maximum: "0",
    stageId: "selection",
    publicationId: randomUUID(),
    requestDigest: `stage-check:v1:${"a".repeat(64)}:${configurationDigest}`,
    result: { text: '{"route":"advance_result"}' },
  } as IExecution;
  const stageStateId = randomUUID();
  const requesterId = randomUUID();
  jest
    .spyOn(service, "find")
    .mockImplementation(async (props) =>
      props?.params?.filters?.and.some(
        ({ column, value }) => column === "stepKey" && value === "stage-check",
      )
        ? [check]
        : [],
    );
  jest
    .spyOn(service, "findById")
    .mockImplementation(async ({ id }) => (id === check.id ? check : null));
  jest
    .spyOn(service, "update")
    .mockImplementation(async ({ id, data }) =>
      id === check.id ? Object.assign(check, data) : null,
    );
  jest.spyOn(service, "messageLinks", "get").mockReturnValue({
    forSource: async () => [{ executionId: check.id }],
    find: async () => [{ variant: "input", socialModuleMessageId: messageId }],
  } as never);
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: async (props: Parameters<Service["stageLinks"]["find"]>[0]) =>
      props?.params?.filters?.and.some(
        ({ column, value }) => column === "variant" && value === "stage",
      )
        ? []
        : [{ variant: "origin-stage", crmModuleTaskStageId: stageStateId }],
  } as never);
  const startRequest = jest.fn();
  const deliverReply = jest.fn();
  const publishResultFromRun = jest.fn();
  const completeStageCheck = jest
    .fn()
    .mockResolvedValue("configuration-changed");
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      task: { get: async () => ({ status: "active" }) },
      tasksToStages: {
        findByIdEvent: async () => ({
          taskId: input.taskId,
          variant: "current",
          detail: { stageId: check.stageId },
        }),
      },
    },
    ecommerce: {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: input.storeId }],
      },
    },
    rbac: {
      subject: {
        workParticipants: {
          find: async () => [
            { variant: "requester", subjectId: requesterId },
            { variant: "executor", subjectId: input.assigneeId },
          ],
        },
        providerConnections: { startRequest },
        orderWork: { publishResultFromRun },
        customerWork: {
          skillSelectionContext: async () => undefined,
          shouldCheckMessageStage: async () => "with-reply",
          stageEntryContinuation: async () => undefined,
          prepareReply: async () => undefined,
          completeStageCheck,
          deliverReply,
          ack: async () => true,
        },
      },
    },
  } as never);
  await expect(service.dispatch(input)).resolves.toEqual({
    id: check.id,
    state: "stale",
  });
  expect(completeStageCheck).toHaveBeenCalledWith(
    { ...input, purpose: "stage-check" },
    check.id,
    expect.objectContaining({ configurationDigest, outcome: "advance_result" }),
  );
  expect(await service.findById({ id: check.id })).toMatchObject({
    state: "stale",
    result: { text: '{"route":"advance_result"}' },
  });
  expect(startRequest).not.toHaveBeenCalled();
  expect(deliverReply).not.toHaveBeenCalled();
  expect(publishResultFromRun).not.toHaveBeenCalled();
});

it.each([
  { outcome: "advance_result", action: "result", advance: true, resume: false },
  { outcome: "advance_reply", action: "reply", advance: true, resume: false },
  { outcome: "stay_result", action: "result", advance: false, resume: false },
  { outcome: "stay_reply", action: "reply", advance: false, resume: false },
  { outcome: "advance_result", action: "result", advance: true, resume: true },
  { outcome: "advance_reply", action: "reply", advance: true, resume: true },
] as const)(
  "keeps $outcome for the selected stage without another provider decision (resume $resume)",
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
    const applied: {
      taskId: string;
      executionId: string;
      stageId: string;
      publicationId: string;
      outcome: string;
    }[] = [];
    const completeStageCheck = async (
      { taskId }: { taskId: string },
      executionId: string,
      {
        stageId,
        publicationId,
        outcome,
      }: { stageId: string; publicationId: string; outcome: string },
    ) => {
      applied.push({ taskId, executionId, stageId, publicationId, outcome });
      return advance;
    };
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
    const decisions = new StageDecisions(service);
    const requested: string[] = [];
    const select = await decisions.route(
      resume ? continuation : input,
      async ({ eventId }) => {
        requested.push(eventId);
        return decisionExecution as IExecution;
      },
      async () => {
        throw new Error("The confirmed decision still applies");
      },
    );
    expect(select.result).toBeUndefined();
    expect(select.input).toEqual(advance ? continuation : input);
    const response = advance
      ? await decisions.entryResponse(select.input)
      : select.stageResponse;
    expect(response).toEqual({
      stageId: productionStage.id,
      publicationId,
      action,
      verdict: advance ? "advance" : "stay",
    });
    expect(applied).toEqual(
      resume
        ? []
        : [
            {
              taskId: input.taskId,
              executionId,
              stageId: initialStageId,
              publicationId,
              outcome,
            },
          ],
    );
    const plan = await new Operations(service).plan(
      select.input,
      async (step) => {
        throw new Error("Unexpected provider operation: " + step.operation);
      },
      response,
    );
    expect(plan.blocked).toBeUndefined();
    expect(requested).toEqual(resume ? [] : [input.eventId]);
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
  const check = {
    id: randomUUID(),
    capability: "decision",
    stepKey: "stage-check",
    assignmentRevision: input.assignmentRevision,
    state: "delivered",
    result: { text: '{"refusal":"Please cancel the whole order."}' },
  } as IExecution;
  const stageState = {
    id: randomUUID(),
    taskId: input.taskId,
    variant: "current",
    detail: { stageId: "draft" },
  };
  const event = {
    id: input.eventId,
    taskId: input.taskId,
    assignmentRevision: input.assignmentRevision,
    pending: false,
  };
  const requesterId = randomUUID();
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: {
        findByIdEvent: async ({ id }: { id: string }) =>
          [event, stageState].find((row) => row.id === id),
      },
      task: {
        get: async () => ({
          status: "closed",
          outcome: "closed-without-result",
        }),
      },
    },
    ecommerce: {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: input.storeId }],
      },
    },
    rbac: {
      subject: {
        customerWork: { stageEntryContinuation: async () => undefined },
        workParticipants: {
          find: async () => [
            { variant: "requester", subjectId: requesterId },
            { variant: "executor", subjectId: input.assigneeId },
          ],
        },
      },
    },
  } as never);
  const eventLink = {
    executionId: check.id,
    variant: "event",
    crmModuleTaskStageId: event.id,
  };
  const originLink = {
    executionId: check.id,
    variant: "origin-stage",
    crmModuleTaskStageId: stageState.id,
  };
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: async (props: Parameters<Service["stageLinks"]["find"]>[0]) => {
      const variant = props?.params?.filters?.and.find(
        ({ column }) => column === "variant",
      )?.value;
      if (variant === "event") return [eventLink];
      if (variant === "stage") return [];
      return [eventLink, originLink];
    },
  } as never);
  jest
    .spyOn(service, "find")
    .mockImplementation(async (props) =>
      props?.params?.filters?.and.some(
        ({ column, value }) => column === "stepKey" && value === "stage-check",
      ) &&
      props.params.filters.and.some(
        ({ column, value }) =>
          column === "capability" && value === check.capability,
      )
        ? [check]
        : [],
    );

  for (const capability of ["text", "image"] as const) {
    await expect(service.dispatch({ ...input, capability })).resolves.toEqual({
      id: check.id,
      state: "delivered",
    });
  }
});

it("resumes a delivered stage entry without another reply or another customer request", async () => {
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
  const requesterId = randomUUID();
  const stage = {
    id: input.stageEntry.stageStateId,
    taskId: input.taskId,
    variant: "current",
    detail: { stageId: "document" },
  };
  const event = {
    id: input.eventId,
    taskId: input.taskId,
    kind: "stage-entry",
    variant: "history",
    assignmentRevision: input.assignmentRevision,
    pending: true,
    detail: { messageId: input.stageEntry.messageId, stageId: "document" },
  };
  const reply = {
    id: randomUUID(),
    capability: "text",
    stepKey: "stage-entry:8:reply",
    assignmentRevision: input.assignmentRevision,
    state: "delivered",
    result: { text: "Your document is ready." },
  } as IExecution;
  const eventLink = {
    executionId: reply.id,
    variant: "event",
    crmModuleTaskStageId: event.id,
  };
  const stageLink = {
    executionId: reply.id,
    variant: "origin-stage",
    crmModuleTaskStageId: stage.id,
  };
  jest.spyOn(service, "find").mockResolvedValue([reply]);
  jest.spyOn(service, "findById").mockResolvedValue(reply);
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: async (props: Parameters<Service["stageLinks"]["find"]>[0]) => {
      const variant = props?.params?.filters?.and.find(
        ({ column }) => column === "variant",
      )?.value;
      if (variant === "event") return [eventLink];
      if (variant === "origin-stage") return [stageLink];
      return [eventLink, stageLink];
    },
  } as never);
  jest.spyOn(service, "messageLinks", "get").mockReturnValue({
    find: async () => [
      { variant: "input", socialModuleMessageId: input.stageEntry.messageId },
    ],
  } as never);
  const crm = {
    tasksToStages: {
      findByIdEvent: async ({ id }: { id: string }) =>
        [event, stage].find((row) => row.id === id),
      hasOtherPendingWork: async () => false,
      finishPending: async (
        id: string,
        finish: () => Promise<void>,
        before: (row: typeof event) => Promise<boolean>,
      ) => {
        expect(id).toBe(event.id);
        if (!(await before(event))) return false;
        event.pending = false;
        await finish();
        return true;
      },
    },
  };
  const ecommerce = {
    storesToCrmModuleFunnels: {
      taskScopes: async () => [{ storeId: input.storeId }],
    },
  };
  const finishCustomerRequest = jest.fn().mockResolvedValue(true);
  const customerWork = new CustomerWork({
    modules: { crm, ecommerce },
    executionStages: { pendingStageEntries: async () => [] },
    workLedger: {
      customerRequest: async () => ({ state: "held" }),
      finishCustomerRequest,
    },
  } as never);
  const deliverReply = jest.spyOn(customerWork, "deliverReply");
  const completeStageCheck = jest.spyOn(customerWork, "completeStageCheck");
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm,
    ecommerce,
    rbac: {
      subject: {
        customerWork,
        workParticipants: {
          find: async () => [
            { variant: "requester", subjectId: requesterId },
            { variant: "executor", subjectId: input.assigneeId },
          ],
        },
      },
    },
  } as never);

  await expect(service.dispatch(input)).resolves.toEqual({
    id: reply.id,
    state: "delivered",
  });
  expect(event.pending).toBe(false);
  const { stageEntry, ...request } = input;
  await expect(service.dispatch(request)).resolves.toEqual({
    id: reply.id,
    state: "delivered",
  });
  await expect(service.findExecution(reply.id)).resolves.toMatchObject({
    eventId: event.id,
    stageEntry,
    state: "delivered",
    result: { text: "Your document is ready." },
  });
  expect(finishCustomerRequest.mock.calls).toEqual([[input.storeId, event.id]]);
  expect(deliverReply).not.toHaveBeenCalled();
  expect(completeStageCheck).not.toHaveBeenCalled();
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
    let pendingEntry = input;
    const stage = {
      id: input.stageEntry.stageStateId,
      taskId: input.taskId,
      variant: "current",
      detail: { stageId: "draft" },
    };
    const event = {
      id: input.eventId,
      taskId: input.taskId,
      kind: "customer-message",
      assignmentRevision: input.assignmentRevision,
      detail: { messageId: input.stageEntry.messageId },
      pending: true,
      queuedAt: null as Date | null,
    };
    const reply = {
      id: randomUUID(),
      capability: "text",
      stepKey: "stage-entry:8:reply",
      assignmentRevision: input.assignmentRevision,
      maximum: "0",
      state: "settled",
      result: { text: "Your draft is ready." },
    } as IExecution;
    const stageLink = {
      variant: "origin-stage",
      executionId: reply.id,
      crmModuleTaskStageId: stage.id,
    };
    const eventLink = {
      variant: "event",
      executionId: reply.id,
      crmModuleTaskStageId: event.id,
    };
    jest.spyOn(service, "find").mockResolvedValue([reply]);
    jest
      .spyOn(service, "findById")
      .mockImplementation(async ({ id }) => (id === reply.id ? reply : null));
    jest
      .spyOn(service, "update")
      .mockImplementation(async ({ id, data }) =>
        id === reply.id ? Object.assign(reply, data) : null,
      );
    jest.spyOn(service, "stageLinks", "get").mockReturnValue({
      find: async (props: Parameters<Service["stageLinks"]["find"]>[0]) => {
        const variant = props?.params?.filters?.and.find(
          ({ column }) => column === "variant",
        )?.value;
        if (variant === "event") return [eventLink];
        if (variant === "origin-stage") return [stageLink];
        return [eventLink, stageLink];
      },
    } as never);
    jest.spyOn(service, "messageLinks", "get").mockReturnValue({
      find: async () => [
        { variant: "input", socialModuleMessageId: input.stageEntry.messageId },
      ],
    } as never);
    const crm = {
      task: {
        withWork: async () => {
          pendingEntry = continuation;
          stage.variant = "closed";
          event.assignmentRevision = continuation.assignmentRevision;
          throw new Error("Conflict error. Stage changed before delivery");
        },
        withTask: async (
          _: unknown,
          run: (task: {
            stageId: string;
            assignmentRevision: number;
          }) => Promise<unknown>,
        ) =>
          run({
            stageId: "review",
            assignmentRevision: pendingEntry.assignmentRevision,
          }),
      },
      tasksToStages: {
        findByIdEvent: async ({ id }: { id: string }) =>
          [event, stage].find((row) => row.id === id),
        finishPending: async (
          id: string,
          finish: () => Promise<void>,
          before: (row: typeof event) => Promise<boolean>,
        ) => {
          if (id !== event.id || !event.pending) return true;
          if (!(await before(event))) return false;
          event.pending = false;
          await finish();
          return true;
        },
        defer: async (id: string) => {
          if (id === event.id && event.pending) event.queuedAt = new Date();
        },
      },
    };
    const ecommerce = {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: input.storeId }],
      },
    };
    const customerWork = new CustomerWork({
      modules: { crm, ecommerce },
      workLedger: { customerRequest: async () => undefined },
    } as never);
    jest
      .spyOn(customerWork, "stageEntryContinuation")
      .mockImplementation(async () => pendingEntry);
    jest
      .spyOn(customerWork, "deliverSettledTextAfterStageChange")
      .mockResolvedValue(state === "delivered");
    jest.spyOn(service, "modules", "get").mockReturnValue({
      crm,
      ecommerce,
      rbac: {
        subject: {
          customerWork,
          workParticipants: {
            find: async () => [
              { variant: "requester", subjectId: "customer" },
              { variant: "executor", subjectId: input.assigneeId },
            ],
          },
        },
      },
    } as never);
    await expect(service.dispatch(input)).resolves.toEqual({
      id: reply.id,
      state,
    });
    await expect(service.findExecution(reply.id)).resolves.toMatchObject({
      eventId: input.eventId,
      stageEntry: input.stageEntry,
      assignmentRevision: input.assignmentRevision,
      state,
      result: { text: "Your draft is ready." },
    });
    expect(event).toMatchObject({
      assignmentRevision: continuation.assignmentRevision,
      pending: true,
      queuedAt: expect.any(Date),
    });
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
      providerMode: "server",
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
    const original = {
      name: "document.pdf",
      mimeType: "application/pdf",
      bytes: new Uint8Array([37, 1]),
    };
    const preview = {
      name: "preview.pdf",
      mimeType: "application/pdf",
      bytes: new Uint8Array([37, 2]),
    };
    const files = new Map([
      ["document", original],
      ["preview", preview],
    ]);
    const deliverReply = jest.fn();
    const publishResultFromRun = jest.fn().mockResolvedValue({
      messageFileId: "published-document",
      previewFileId: "published-preview",
    });
    const transition = jest.fn().mockResolvedValue({
      ...task,
      status: "closed",
      outcome: "completed",
    });

    jest
      .spyOn(service, "byReservationTransactionIds")
      .mockResolvedValue([execution] as never);
    jest.spyOn(service, "findById").mockResolvedValue(execution as never);
    jest
      .spyOn(service, "update")
      .mockImplementation(
        async ({ data }) => Object.assign(execution, data) as never,
      );
    jest.spyOn(service, "stageLinks", "get").mockReturnValue({
      find: async () => [
        { variant: "origin-stage", crmModuleTaskStageId: "stage-state" },
        { variant: "event", crmModuleTaskStageId: scope.eventId },
      ],
    } as never);
    jest.spyOn(service, "modules", "get").mockReturnValue({
      fileStorage: {
        file: {
          privateContent: {
            findById: async ({ id }: { id: string }) => files.get(id),
          },
        },
      },
      crm: {
        tasksToStages: {
          findByIdEvent: async () => ({
            taskId: scope.taskId,
            variant: "current",
            detail: { stageId: task.stageId },
          }),
        },
        task: {
          withWork: async (
            _input: unknown,
            operation: (value: object) => unknown,
          ) => operation({ task, stage }),
          get: jest.fn().mockResolvedValue(task),
          transition,
        },
      },
      ecommerce: {
        storesToCrmModuleFunnels: {
          taskScopes: async () => [{ storeId: scope.storeId }],
        },
      },
      rbac: {
        subject: {
          workParticipants: {
            find: async () => [
              { variant: "requester", subjectId: task.customerId },
              { variant: "executor", subjectId: scope.assigneeId },
            ],
          },
          workLedger: {
            pendingReconciliations: async () => [
              {
                id: "reservation",
                executionId: execution.id,
                storeId: scope.storeId,
                providerWork: { providerMode: "server" },
              },
            ],
          },
          customerWork: { deliverReply },
          orderWork: { publishResultFromRun },
        },
      },
    } as never);

    await service.reconcile();
    expect(execution.state).toBe("delivered");
    expect(publishResultFromRun.mock.calls).toEqual([
      [
        expect.objectContaining({
          ...scope,
          executionId: execution.id,
          original,
          preview,
        }),
      ],
    ]);
    expect(deliverReply.mock.calls).toEqual([
      [
        expect.objectContaining({
          ...scope,
          executionId: execution.id,
          text: execution.result.text,
          orderResultFileId: "published-document",
        }),
      ],
    ]);
    if (actionId) {
      expect(transition.mock.calls).toEqual([
        [
          expect.objectContaining({
            storeId: scope.storeId,
            taskId: scope.taskId,
            actionId,
            operationKey: "work-transition:event:4",
            evidence: { kind: "model-result", fileId: "published-document" },
          }),
        ],
      ]);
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
  const service = new Service({
    atomic: async (_key: string, operation: () => Promise<unknown>) =>
      operation(),
  } as never);
  const input = {
    storeId: randomUUID(),
    taskId: randomUUID(),
    eventId: randomUUID(),
    assigneeId: randomUUID(),
    assignmentRevision: 1,
    capability: "text" as const,
  };
  const task = {
    id: input.taskId,
    storeId: input.storeId,
    customerId: "customer",
    orderId: "order",
    assigneeId: input.assigneeId,
    assigneeKind: "ai",
    assignmentRevision: input.assignmentRevision,
    publicationId: "publication",
    stageId: "draft",
    status: "active",
  };
  const stage = {
    id: task.stageId,
    name: "Draft",
    instruction: "Prepare the document.",
    output: "pdf",
    actions: [
      {
        id: "finish",
        name: "Finish",
        actors: ["ai"],
        evidence: ["model-result"],
        outcome: "completed",
      },
    ],
  };
  const event = { id: input.eventId, variant: "history", pending: true };
  const work = { task, stage, event, isServiceOrder: false };
  let execution: IExecution | null = null;
  jest.spyOn(service, "create").mockImplementation(async ({ data }) => {
    execution = { ...data, id: "execution" } as IExecution;
    return execution;
  });
  jest.spyOn(service, "findById").mockImplementation(async () => execution);
  jest
    .spyOn(service, "update")
    .mockImplementation(async ({ data }) => Object.assign(execution!, data));
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    link: async () => undefined,
    find: async () =>
      execution
        ? [
            { variant: "origin-stage", crmModuleTaskStageId: "stage-state" },
            { variant: "event", crmModuleTaskStageId: input.eventId },
          ]
        : [],
  } as never);
  jest.spyOn(service, "transactionLinks", "get").mockReturnValue({
    create: async () => undefined,
  } as never);
  const pdfBodies: string[] = [];
  const replies: { executionId: string; text: string }[] = [];
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      task: {
        get: async () => task,
        getWork: async () => work,
        assignmentForWork: async (current: object) => current,
        withTask: async (_input: unknown, run: (task: object) => unknown) =>
          run(task),
        withWork: async (_input: unknown, run: (value: object) => unknown) =>
          run(work),
      },
      tasksToStages: {
        stateForTask: async () => ({ id: "stage-state" }),
        findByIdEvent: async () => ({
          taskId: task.id,
          pending: true,
          variant: "current",
          detail: { stageId: stage.id },
        }),
      },
    },
    ecommerce: {
      order: {
        work: {
          findByOrder: async () => ({
            kind: "individual-service",
            storeId: task.storeId,
            taskId: task.id,
            customerId: task.customerId,
          }),
        },
      },
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: task.storeId }],
      },
    },
    rbac: {
      subject: {
        workParticipants: {
          create: async () => undefined,
          find: async () => [
            { variant: "requester", subjectId: task.customerId },
            { variant: "executor", subjectId: task.assigneeId },
          ],
        },
        workLedger: { recordCustomerCharge: async () => "payment" },
        customerWork: {
          stageEntryContinuation: async () => undefined,
          prepareReply: async () => undefined,
          shouldCheckMessageStage: async () => false,
          stageEntryDecision: async () => undefined,
          skillSelectionContext: async () => undefined,
          openMcpForRun: async () => undefined,
          openPublicSearchForRun: async () => undefined,
          workFunding: async () => ({
            payer: "store-owner",
            currencyId: "currency",
          }),
          contextForRun: async () => ({
            messages: [{ role: "user", content: "Prepare my document." }],
            sourceVersions: [],
          }),
          requesterId: async () => task.customerId,
          deliverReply: async (reply: (typeof replies)[number]) => {
            replies.push(reply);
          },
          deliverEmployeeTrainingFailure: async () => false,
          ack: async () => true,
        },
        orderWork: {
          preparePdfResult: async (_id: string, body: string) => {
            pdfBodies.push(body);
            throw new Error("conversion failed");
          },
        },
        providerConnections: {
          workScope: () => undefined,
          resolveWork: async () => ({
            mode: "identity",
            provider: "openai",
            model: "gpt-4.1-mini",
            connectionId: "connection",
            identityId: "identity",
            version: "v1",
            terms: {
              maxInputTokens: 32000,
              maxOutputTokens: 1100,
              inputUsdPerMillion: "1",
              outputUsdPerMillion: "1",
              settlementCurrency: "usd",
              workMultiplier: "0",
            },
          }),
          credential: async () => "test-credential",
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
    const state = artifactText ? "failed" : "delivered";
    await expect(service.dispatch(input)).resolves.toEqual({
      id: "execution",
      state,
    });
    expect(await service.findById({ id: "execution" })).toMatchObject({
      state,
      result: { text: artifactText ? "" : question },
    });
    expect(pdfBodies).toEqual(artifactText ? [artifactText] : []);
    expect(replies).toEqual(
      artifactText
        ? []
        : [
            expect.objectContaining({
              executionId: "execution",
              text: question,
            }),
          ],
    );
    if (artifactText) {
      expect(JSON.stringify(execution)).not.toContain(artifactText);
    }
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
    summary?: string;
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
  } as never);
  const selectImageOptions = jest.spyOn(service as never, "executeStep");
  if (conversation?.summary) {
    selectImageOptions.mockResolvedValue({
      state: "delivered",
      result: { text: conversation.summary },
    } as never);
  }
  if (conversation?.imageOptions) {
    selectImageOptions.mockResolvedValue({
      state: "delivered",
      stageId: stage.id,
      publicationId: task.publicationId,
      result: { text: JSON.stringify(conversation.imageOptions.options) },
    } as never);
  }
  jest.spyOn(service, "find").mockResolvedValue([]);
  const executions = new Map<string, IExecution>();
  jest.spyOn(service, "create").mockImplementation(async ({ data }) => {
    const saved = { ...data, id: "execution" } as IExecution;
    executions.set(saved.id, saved);
    return saved;
  });
  jest.spyOn(service, "update").mockImplementation(async ({ id, data }) => {
    const saved = executions.get(id);
    if (!saved) throw new Error("Missing execution");
    if (data.assignmentRevision === null) {
      throw new Error("Assigned work requires an assignment revision");
    }
    const updated = {
      ...saved,
      ...data,
      assignmentRevision: data.assignmentRevision ?? saved.assignmentRevision,
    };
    executions.set(id, updated);
    return updated;
  });
  const reservation = {
    executionId: "execution",
    variant: "reservation",
    billingModuleTransactionId: "reservation",
  };
  jest.spyOn(service, "transactionLinks", "get").mockReturnValue({
    find: jest.fn().mockResolvedValue([reservation]),
    create: jest.fn(),
  } as never);
  const holds: {
    storeId: string;
    executionId: string;
    actorId: string;
    operationKey: string;
    state: "held" | "released";
    id: string;
  }[] = [];
  const reserve =
    configured?.reserve ??
    (async (data: (typeof holds)[number]) => {
      const record = { ...data, id: "reservation", state: "held" as const };
      holds.push(record);
      return record;
    });
  const links: {
    executionId: string;
    crmModuleTaskStageId: string;
    crmModuleTaskStageEventId: string;
  }[] = [];
  const participants: {
    executionId: string;
    variant: string;
    origin: boolean;
    subjectId: string;
  }[] = [];
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    link: async (data: (typeof links)[number]) => {
      links.push(data);
    },
    find: async () =>
      links.flatMap((link) => [
        {
          variant: "origin-stage",
          crmModuleTaskStageId: link.crmModuleTaskStageId,
        },
        {
          variant: "event",
          crmModuleTaskStageId: link.crmModuleTaskStageEventId,
        },
      ]),
  } as never);
  const receipts = new Map<string, unknown>();
  const changeProviderWork = async (
    storeId: string,
    executionId: string,
    update: (value: unknown) => unknown,
  ) => {
    if (storeId !== input.storeId) throw new Error("Unexpected billing store");
    receipts.set(executionId, update(receipts.get(executionId)));
  };
  const releaseByReservationId = async (storeId: string, id: string) => {
    const hold = holds.find(
      (entry) => entry.storeId === storeId && entry.id === id,
    );
    if (!hold) throw new Error("Unknown reservation");
    hold.state = "released";
    return hold;
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    ecommerce: {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: input.storeId }],
      },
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
        findByIdEvent: async () => ({
          taskId: input.taskId,
          variant: "current",
          detail: { stageId: stage.id },
        }),
        stateForTask: jest.fn().mockResolvedValue({ id: "stage-state" }),
      },
    },
    rbac: {
      subject: {
        latestProviderOperationsForTask: jest
          .fn()
          .mockResolvedValue(conversation?.providerOperations ?? []),
        module: {
          subjectsToIdentities: {
            historicalProviderConnection: jest.fn().mockResolvedValue({
              subjectId: input.assigneeId,
              identityId: configured?.identityId ?? binding.identityId,
            }),
          },
        },
        workParticipants: {
          create: async ({ data }: { data: (typeof participants)[number] }) => {
            participants.push(data);
            return data;
          },
          find: async () => participants,
        },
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
  expect(executions.get("execution")?.budget?.scope).toBe("task");
  expect(holds).toMatchObject([
    {
      state: "held",
      executionId: "execution",
      operationKey: "work:execution",
      storeId: input.storeId,
      actorId: originalRequesterId ?? task.customerId,
    },
  ]);
  expect(links).toEqual([
    {
      executionId: "execution",
      crmModuleTaskStageId: "stage-state",
      crmModuleTaskStageEventId: input.eventId,
    },
  ]);
  expect(participants).toHaveLength(2);
  expect(participants).toEqual(
    expect.arrayContaining([
      {
        executionId: "execution",
        variant: "requester",
        origin: true,
        subjectId: originalRequesterId ?? task.customerId,
      },
      {
        executionId: "execution",
        variant: "executor",
        origin: true,
        subjectId: input.assigneeId,
      },
    ]),
  );
  const projected = receipts.get("execution");
  expect(projected).toBeDefined();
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
  return {
    request,
    prepared: result,
    service,
    input,
    holds,
    executions,
    receipts,
  };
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
  const { request, prepared, service, input } = await prepareStageExecution(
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
    service.modules.rbac.subject.latestProviderOperationsForTask,
  ).toHaveBeenCalledWith({
    taskId: input.taskId,
    executorSubjectId: input.assigneeId,
    before: new Date("2026-12-10T12:00:00Z"),
  });
  const network = jest
    .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
    .mockResolvedValue(
      Response.json({
        id: "completion",
        usage: { prompt_tokens: 300, completion_tokens: 20 },
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: {
                  kind: "clarify",
                  clarification: "Which operation?",
                },
              }),
            },
          },
        ],
      }),
    );
  await sendWork(request, "fixture", network);
  const [route, init] = network.mock.calls[0];
  expect(route).toBe("https://api.openai.com/v1/chat/completions");
  const body = JSON.parse(String(init?.body));
  expect(body.model).toBe("gpt-4.1-mini");
  expect(body.messages).toContainEqual({
    role: "system",
    content: expect.stringContaining(
      JSON.stringify(recordedProviderOperations),
    ),
  });
  expect(body.messages).toContainEqual({
    role: "system",
    content: expect.stringContaining(
      'Model selected for this reply: {"provider":"openai","model":"gpt-4.1-mini"}',
    ),
  });
  expect(prepared.execution).toMatchObject({
    capability: "text",
    stepKey: "reply",
    provider: "openai",
    model: "gpt-4.1-mini",
    state: "dispatching",
  });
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
        tools: [tool],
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
    service.modules.rbac.subject.latestProviderOperationsForTask,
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
  const earlier = {
    role: "user" as const,
    content: "Earlier conversation ".repeat(600),
  };
  const current = { role: "user" as const, content: "Please continue." };
  const maxInputTokens = 4000;
  const request = await prepareStageReply(
    "openrouter",
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      summary: "The buyer previously chose steel.",
      messages: [limits, earlier, current],
      evidence: [],
      maxInputTokens,
      checkedReply: true,
    },
  );
  const instructions = request.messages
    .filter(({ role }) => role === "system")
    .map(({ content }) => content)
    .join("\n");
  expect(instructions).toMatch(/\b(?:remains?|stays?)\b[^.!?\n]*\bstage\b/i);
  expect(instructions).toContain("The buyer confirmed the placement.");
  expect(instructions).toContain("Ask which placement they selected.");
  expect(request.messages).toContainEqual(limits);
  expect(instructions).toContain("Select a concept");
  expect(instructions).toMatch(
    /\b(?:deliver|send|attach)\w*\b[^.!?\n]*\bPNG\b[^.!?\n]*\bchat\b/i,
  );
  expect(instructions).not.toContain("1024");
  expect(request.messages).not.toContainEqual(earlier);
  expect(request.messages).toContainEqual({
    role: "assistant",
    content: expect.stringContaining("The buyer previously chose steel."),
  });
  expect(request.messages.at(-1)).toEqual(current);
  expect(estimateWork(request).input).toBeLessThanOrEqual(maxInputTokens);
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
          summary: "Warranty for the steel finish was confirmed earlier.",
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
          if (
            length === 10 ||
            (!decision && length === 100 && !request.compacted)
          ) {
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
          summary: "Old customer turns",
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

it.each(["openai", "openrouter"] as const)(
  "includes the catalog question and stage evidence in the %s request",
  async (provider) => {
    const request = await prepareStageReply(provider, true);

    expect(request.messages).toContainEqual({
      role: "system",
      content: expect.stringContaining(
        "Record the product colors. Keep wholesale prices confidential.",
      ),
    });
    expect(request.messages).toContainEqual({
      role: "system",
      content: expect.stringContaining("Collection: Line A17"),
    });
    expect(request.messages).toContainEqual({
      role: "user",
      content:
        "What collection is this chair from? Cream, green and ochre are confirmed.",
    });
    expect(request.actions).toEqual([
      expect.objectContaining({ id: "allowed", nextStageId: "font" }),
    ]);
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
          lockMemberships: async () => {},
          find: async ({
            params,
          }: {
            params: { filters: { and: { column: string; value: unknown }[] } };
          }) => {
            const requested = params.filters.and.find(
              ({ column }) => column === "subjectId",
            )?.value;
            if (requested === ownerId)
              return [
                {
                  subjectId: ownerId,
                  ecommerceModuleStoreId: storeId,
                  variant: "owner",
                },
              ];
            if (requested === subjectId)
              return [
                {
                  subjectId,
                  ecommerceModuleStoreId: storeId,
                  variant: "crm-agent",
                },
              ];
            return [
              {
                subjectId: ownerId,
                ecommerceModuleStoreId: storeId,
                variant: "owner",
              },
            ];
          },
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
      const { prepared, input, service, holds, executions, receipts } =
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
      if (operation === "revoke") await providers.revoke(ownerId, command);
      else
        await providers.rotate(ownerId, {
          ...command,
          secret: "synthetic-replacement-key",
        });
      expect(connection.version).not.toBe(pin);
      expect(connection.active).toBe(operation === "rotate");
      const internals = service as unknown as {
        prepare: Service["prepare"];
      };
      jest.spyOn(internals, "prepare").mockResolvedValue(prepared);
      await expect(service["execute"](input)).resolves.toEqual({
        id: "execution",
        state: "failed",
      });
      expect(executions.get("execution")?.state).toBe("failed");
      expect(receipts.get("execution")).toMatchObject({ state: "failed" });
      expect(holds).toMatchObject([{ storeId, state: "released" }]);
      expect(network).not.toHaveBeenCalled();
      expect(credentialForDispatch).toHaveBeenCalledTimes(1);
    } finally {
      network.mockRestore();
    }
  },
);

it("releases the store hold and identifies a rejected agent key without exposing the provider response", async () => {
  const { input, prepared, service, holds, executions, receipts } =
    await prepareStageExecution("openai", false);
  const internals = service as unknown as {
    prepare: Service["prepare"];
  };
  jest.spyOn(internals, "prepare").mockResolvedValue(prepared);
  const ack = jest.fn();
  const subject = service.modules.rbac.subject;
  Object.assign(subject.customerWork, { ack });
  Object.assign(subject.providerConnections, {
    startRequest: async (
      _storeId: string,
      _subjectId: string,
      _pin: unknown,
      start: (secret: string) => Promise<Response>,
    ) => ({
      response: start("test-credential"),
    }),
  });
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({ error: "private provider detail" }, { status: 401 }),
    );
  try {
    const result = await service["execute"](input);
    const saved = executions.get("execution")!;
    const projection = receipts.get(saved.id);
    expect(result).toEqual({ id: saved.id, state: "failed" });
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/api\.openai\.com\/v1\//),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-credential",
        }),
      }),
    );
    expect(saved.state).toBe("failed");
    expect(holds).toMatchObject([
      { storeId: input.storeId, state: "released" },
    ]);
    expect(projection).toMatchObject({ state: "failed" });
    expect(ack).toHaveBeenCalledWith({
      eventId: input.eventId,
      assignmentRevision: input.assignmentRevision,
      failed: true,
      replyFailure: "agent-key",
    });
    expect(
      JSON.stringify({
        result,
        saved,
        projection,
        acknowledgements: ack.mock.calls,
      }),
    ).not.toContain("private provider detail");
  } finally {
    network.mockRestore();
  }
});

it("releases an unsent reservation when a manager takes over before provider dispatch", async () => {
  const { input, prepared, service, holds, executions, receipts } =
    await prepareStageExecution("openai", false);
  const internals = service as unknown as {
    prepare: Service["prepare"];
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
  const post = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider call"));
  try {
    await expect(service["execute"](input)).resolves.toMatchObject({
      state: "stale",
    });
    expect(post).not.toHaveBeenCalled();
    expect(holds).toMatchObject([
      { storeId: input.storeId, state: "released" },
    ]);
    expect(executions.get("execution")?.state).toBe("stale");
    expect(receipts.get("execution")).toMatchObject({ state: "stale" });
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

it.each(["openai", "openrouter"] as const)(
  "prepares the %s stage reply without permitted references",
  async (provider) => {
    const request = await prepareStageReply(provider, false);

    expect(request.messages).toEqual([
      {
        role: "system",
        content: expect.stringContaining(
          "Record the product colors. Keep wholesale prices confidential.",
        ),
      },
      {
        role: "user",
        content:
          "What collection is this chair from? Cream, green and ochre are confirmed.",
      },
    ]);
    expect(request.messages[0].content).not.toContain("Current references");
    expect(request.messages[0].content).not.toContain("Line A17");
    expect(request.messages[0].content).toContain('"actionId":"allowed"');
    expect(request.actions).toEqual([
      expect.objectContaining({ id: "allowed", nextStageId: "font" }),
    ]);
  },
);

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
  const service = new Service({
    atomic: (_: string, operation: () => Promise<unknown>) => operation(),
  } as never);
  const record = {
    id: "reservation",
    executionId: "execution",
    storeId: "store",
    providerWork: {
      providerMode: "server",
      state: "settled",
      providerRequestId: "provider-request",
      usd: "0.01",
    },
  } as const;
  const execution = {
    id: "execution",
    storeId: "store",
    state: "settled",
    providerMode: "server",
    providerRequestId: "provider-request",
    stepKey: "stage-check",
    maximum: "1",
    terms: { settlementCurrency: "usd" },
    result: {
      text: "completed",
      usage: {
        inputTokens: 10,
        outputTokens: 1,
        usd: "0.01",
        basis: "provider",
      },
    },
    billingModuleTransactionId: record.id,
  };
  jest
    .spyOn(service, "byReservationTransactionIds")
    .mockImplementation(async (ids) =>
      ids.length === 1 && ids[0] === record.id ? [execution as never] : [],
    );
  jest.spyOn(service, "findById").mockResolvedValue(execution as never);
  jest
    .spyOn(service, "update")
    .mockImplementation(
      async ({ data }) => Object.assign(execution, data) as never,
    );
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: async () => [
      { variant: "origin-stage", crmModuleTaskStageId: "stage-state" },
      { variant: "event", crmModuleTaskStageId: "event" },
    ],
  } as never);
  let pending = [{ ...record, storeId: "unrelated-store" }];
  let receipt: unknown = record.providerWork;
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: {
        findByIdEvent: async () => ({
          taskId: "task",
          variant: "current",
          detail: { stageId: "draft" },
        }),
      },
    },
    ecommerce: {
      storesToCrmModuleFunnels: {
        taskScopes: async () => [{ storeId: "store" }],
      },
    },
    rbac: {
      subject: {
        workParticipants: {
          find: async () => [
            { variant: "requester", subjectId: "customer" },
            { variant: "executor", subjectId: "worker" },
          ],
        },
        workLedger: {
          pendingReconciliations: async () => pending,
          changeProviderWork: async (
            _storeId: string,
            _executionId: string,
            update: (previous: unknown) => unknown,
          ) => {
            receipt = update(receipt);
          },
        },
      },
    },
  } as never);

  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider request"));
  try {
    await service.reconcile();
    expect(execution.state).toBe("settled");
    expect(receipt).toEqual(record.providerWork);

    pending = [record];
    await service.reconcile();
    expect(execution.state).toBe("delivered");
    expect(receipt).toMatchObject({
      state: "delivered",
      providerRequestId: "provider-request",
      usd: "0.01",
    });
    expect(network).not.toHaveBeenCalled();
  } finally {
    network.mockRestore();
  }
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
  const record = {
    id: "reservation",
    executionId: execution.id,
    storeId: execution.storeId,
    providerWork: {
      providerMode: execution.providerMode,
      connectionId: execution.providerConnectionId,
      state: "unknown",
      providerRequestId: execution.providerRequestId,
      reconcileRequested: true,
    },
  };
  jest
    .spyOn(service, "byReservationTransactionIds")
    .mockImplementation(async (ids) =>
      ids.includes(record.id) ? [execution as never] : [],
    );
  jest
    .spyOn(service, "update")
    .mockImplementation(
      async ({ data }) => Object.assign(execution, data) as never,
    );
  const providers = new ProviderConnections({
    findById: async () => ({ variant: "agent" }),
    module: {
      identity: {
        outboundProvider: async () => ({ provider: "openrouter" }),
        credentialForDispatch: async () => "rotated-credential",
      },
      subjectsToIdentities: {
        withProviderSubjectLock: async (
          _id: string,
          run: () => Promise<unknown>,
        ) => run(),
        providerConnection: async () => ({
          id: execution.providerConnectionId,
          identityId: execution.providerIdentityId,
          subjectId: execution.executorId,
          version: "rotated-version",
          active: true,
        }),
      },
      subjectsToEcommerceModuleStores: {
        find: async () => [{ subjectId: execution.executorId }],
      },
    },
  } as never);
  let receipt: unknown = record.providerWork;
  jest.spyOn(service, "modules", "get").mockReturnValue({
    rbac: {
      subject: {
        providerConnections: providers,
        workLedger: {
          pendingReconciliations: async () => [record],
          changeProviderWork: async (
            storeId: string,
            executionId: string,
            update: (previous: unknown) => unknown,
          ) => {
            if (
              storeId === record.storeId &&
              executionId === record.executionId
            )
              receipt = update(receipt);
          },
        },
      },
    },
  } as never);
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected provider request"));
  try {
    await service.reconcile();
    expect(execution).toMatchObject({
      state: "unknown",
      credentialVersion: "original-version",
      providerRequestId: "original-request",
    });
    expect(network).not.toHaveBeenCalled();
    expect(receipt).toMatchObject({
      ...record.providerWork,
      reconcileRequested: false,
      checkedAt: expect.any(String),
    });
  } finally {
    network.mockRestore();
  }
});
