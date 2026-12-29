import { randomUUID } from "node:crypto";
import { customerWorkReplyFailureNoticeKey } from "@sps/rbac/models/subject/sdk/model";
import { Service as CustomerWork } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/ecommerce/customer-work";
import {
  InsufficientStoreWorkBalance,
  InsufficientWorkBalance,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/work-ledger";
import { Service } from "../index";
import { McpCatalogUnavailable } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/social-module/profile/mcp/catalog";

const item = {
  eventId: randomUUID(),
  taskId: randomUUID(),
  storeId: randomUUID(),
  assigneeId: randomUUID(),
  assignmentRevision: 1,
  capability: "text" as const,
};
function fixture() {
  const hasExecution = jest.fn().mockResolvedValue(false);
  const service = new Service({
    atomic: async (_key: string, run: () => Promise<unknown>) => run(),
  } as never);
  service.hasUnfinishedOrReplyExecution = hasExecution;
  let preparationFailures = 0;
  let pending = true;
  const deliveries: { taskId: string; eventId: string }[] = [];
  const failures: { eventId: string; reason: string }[] = [];
  const closed: { eventId: string; failed?: boolean }[] = [];
  const intake = {
    listPendingWork: jest.fn(async () =>
      pending ? [{ ...item, preparationFailures }] : [],
    ),
    retryPreparation: jest.fn(
      async (_id: string, previous: number, _delay: number) => {
        if (previous !== preparationFailures) {
          return false;
        }
        preparationFailures++;
        return true;
      },
    ),
    defer: jest.fn(),
    prepareReply: jest.fn(),
    stageEntryContinuation: jest.fn().mockResolvedValue(undefined),
    notifyStoreFundingDelay: jest.fn().mockResolvedValue(false),
    ack: async (outcome: { eventId: string; failed?: boolean }) => {
      closed.push(outcome);
      pending = false;
    },
    deliverEmployeeTrainingFailure: jest.fn(
      async (work: typeof item, reason: string) => {
        failures.push({ eventId: work.eventId, reason });
        return true;
      },
    ),
    failForCustomerWalletBalance: async (work: typeof item, reason: string) => {
      failures.push({ eventId: work.eventId, reason });
      pending = false;
      return true;
    },
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: { findByIdEvent: jest.fn().mockResolvedValue(null) },
    },
    rbac: { subject: { customerWork: intake } },
  } as never);
  const dispatch = jest
    .spyOn(service, "dispatch")
    .mockImplementation(async ({ taskId, eventId }) => {
      deliveries.push({ taskId, eventId });
      pending = false;
      return { id: "execution", state: "delivered" };
    });
  return {
    service,
    intake,
    dispatch,
    hasExecution,
    failures,
    closed,
    deliveries,
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("rechecks an empty queue and recovers a pre-provider outage in the same task", async () => {
  const { service, intake, dispatch, deliveries, failures } = fixture();
  const other = {
    ...item,
    taskId: randomUUID(),
    eventId: randomUUID(),
    preparationFailures: 0,
  };
  const addressed = intake.listPendingWork.getMockImplementation()!;
  intake.listPendingWork
    .mockImplementation(async ({ taskId }: { taskId?: string } = {}) =>
      taskId === item.taskId ? addressed() : [other],
    )
    .mockResolvedValueOnce([]);
  dispatch.mockRejectedValueOnce(
    new McpCatalogUnavailable(new Error("connection refused")),
  );
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(deliveries).toEqual([{ taskId: item.taskId, eventId: item.eventId }]);
  await expect(addressed()).resolves.toEqual([]);
  expect(failures).toEqual([]);
});

it("requests one employee MCP failure report and clears pending work after the preparation retries", async () => {
  const { service, intake, dispatch, failures, closed } = fixture();
  const startedAt = Date.now();
  const attempts: number[] = [];
  dispatch.mockImplementation(async () => {
    attempts.push(Date.now() - startedAt);
    throw new McpCatalogUnavailable(new Error("ECONNREFUSED"));
  });
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(attempts).toEqual([0, 1000, 6000, 36000]);
  expect(failures).toEqual([{ eventId: item.eventId, reason: "mcp" }]);
  expect(closed).toEqual([{ eventId: item.eventId, failed: true }]);
  await expect(intake.listPendingWork()).resolves.toEqual([]);
});

it("leaves an unknown provider outcome to reconciliation", async () => {
  const { service, intake, dispatch, failures, closed } = fixture();
  const charges: string[] = [];
  dispatch.mockImplementation(async ({ eventId }) => {
    charges.push(eventId);
    return { id: "paid", state: "unknown" };
  });
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(charges).toEqual([item.eventId]);
  expect(closed).toEqual([]);
  expect(failures).toEqual([]);
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 0 },
  ]);
});

it.each([
  ["dispatch", "wallet-balance"],
  ["dispatch", "wallet-unavailable"],
  ["drain", "wallet-balance"],
  ["drain", "wallet-unavailable"],
] as const)(
  "publishes a metered reservation refusal through %s before generation (%s)",
  async (entry, reason) => {
    const { service, intake, dispatch, failures } = fixture();
    dispatch.mockRestore();
    jest
      .spyOn(
        service as unknown as { runPending: () => Promise<never> },
        "runPending",
      )
      .mockRejectedValue(new InsufficientWorkBalance(reason));
    if (entry === "drain") {
      await expect(service.drain()).resolves.toBe(true);
    } else {
      await expect(service.dispatch(item)).resolves.toEqual({
        id: item.eventId,
        state: "failed",
      });
    }
    await expect(intake.listPendingWork()).resolves.toEqual([]);
    await expect(service.drain()).resolves.toBe(false);
    expect(failures).toEqual([{ eventId: item.eventId, reason }]);
  },
);

it("replays a recorded refusal without preparing new paid work", async () => {
  const { service, intake, dispatch, failures } = fixture();
  dispatch.mockRestore();
  const event = { ...item, id: item.eventId, pending: false };
  const refusal = {
    workReplyKey: customerWorkReplyFailureNoticeKey(event.id),
    metadata: { customerWorkReplyFailure: "wallet-balance" },
  };
  const stages = service.modules.crm.tasksToStages;
  jest.mocked(stages.findByIdEvent).mockResolvedValue(event as never);
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: jest.fn().mockResolvedValue([]),
  } as never);
  const customerWork = new CustomerWork({
    modules: {
      crm: {
        tasksToStages: stages,
        task: {
          get: async () => ({ id: item.taskId, storeId: item.storeId }),
          findById: async () => ({
            id: item.taskId,
            openingKey: "customer-order",
          }),
        },
      },
      social: { message: { find: async () => [refusal] } },
    },
  } as never);
  intake.deliverEmployeeTrainingFailure.mockImplementation((work) =>
    customerWork.deliverEmployeeTrainingFailure(work, "provider"),
  );
  intake.prepareReply.mockImplementation((input) =>
    customerWork.prepareReply(input),
  );
  await expect(service.dispatch(item)).resolves.toEqual({
    id: item.eventId,
    state: "failed",
  });
  await expect(intake.listPendingWork()).resolves.toEqual([]);
  expect(failures).toEqual([]);
});

it("keeps a store funding delay pending without a second buyer refusal", async () => {
  const { service, intake, dispatch } = fixture();
  dispatch.mockRestore();
  const task = {
    ...item,
    id: item.taskId,
    orderId: randomUUID(),
    stageId: randomUUID(),
    assigneeKind: "ai",
    status: "active",
  };
  const action = {
    id: randomUUID(),
    variant: "ai-execution",
    payload: {
      version: 1,
      phase: "reply_generation",
      runId: `reply:${item.eventId}`,
      triggerMessageId: randomUUID(),
      replySocialProfileId: item.assigneeId,
      status: "running",
      startedAt: new Date().toISOString(),
      steps: [],
    },
  };
  const stages = service.modules.crm.tasksToStages;
  jest.mocked(stages.findByIdEvent).mockImplementation(
    async () =>
      ({
        ...item,
        id: item.eventId,
        kind: "customer-message",
        pending: (await intake.listPendingWork()).length > 0,
        detail: {
          messageId: action.payload.triggerMessageId,
          replyActionId: action.id,
        },
      }) as never,
  );
  const customerWork = new CustomerWork({
    modules: {
      crm: {
        tasksToStages: stages,
        task: {
          withTask: async (
            _input: unknown,
            run: (value: typeof task) => Promise<unknown>,
          ) => run(task),
          getFunnel: async () => ({
            definition: { stages: [{ id: task.stageId, name: "Reply" }] },
          }),
        },
      },
      ecommerce: {
        order: {
          work: {
            findByOrder: async () => ({ ...item, kind: "individual-service" }),
          },
        },
      },
      social: {
        action: {
          findById: async () => action,
          update: async ({
            data,
          }: {
            data: { payload: typeof action.payload };
          }) => {
            action.payload = data.payload;
          },
        },
      },
    },
  } as never);
  const notices: Parameters<CustomerWork["postOrderNotice"]>[1][] = [];
  jest
    .spyOn(customerWork, "postOrderNotice")
    .mockImplementation(async (_task, notice) => {
      notices.push(notice);
      return "notice";
    });
  intake.prepareReply.mockImplementation((input) =>
    customerWork.prepareReply(input),
  );
  intake.notifyStoreFundingDelay.mockImplementation((input) =>
    customerWork.notifyStoreFundingDelay(input),
  );
  Object.assign(intake, {
    shouldCheckMessageStage: async () => false,
    stageEntryDecision: customerWork.stageEntryDecision.bind(customerWork),
  });
  jest.spyOn(service, "stageLinks", "get").mockReturnValue({
    find: jest.fn().mockResolvedValue([]),
  } as never);
  jest
    .spyOn(service, "resolveWorkSkill")
    .mockRejectedValue(new InsufficientStoreWorkBalance());
  await expect(service.dispatch(item)).resolves.toEqual({
    id: item.eventId,
    state: "awaiting-funds",
  });
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 0 },
  ]);
  expect(action.payload).toMatchObject({ status: "awaiting-funds" });
  expect(notices).toEqual([
    {
      key: `work-funding-delay:${item.eventId}`,
      source: "rbac.work-funding-delay",
      text: "Work is paused until the store funds its USD account.",
    },
  ]);
});

it("leaves an unsettled provider operation recoverable", async () => {
  const { service, intake, dispatch, failures, closed } = fixture();
  dispatch.mockRestore();
  const settlement = new Error(
    "Payment required. Insufficient available wallet balance to settle actual work",
  );
  jest
    .spyOn(
      service as unknown as { runPending: () => Promise<never> },
      "runPending",
    )
    .mockRejectedValue(settlement);
  intake.deliverEmployeeTrainingFailure.mockResolvedValue(false);
  await expect(service.dispatch(item)).rejects.toBe(settlement);
  expect(failures).toEqual([]);
  expect(closed).toEqual([]);
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 0 },
  ]);
});

it("does not dispatch after another worker records an execution during the backoff", async () => {
  const { service, hasExecution, dispatch, intake } = fixture();
  const executions: { eventId: string; id: string }[] = [];
  hasExecution.mockImplementation(async (eventId: string) =>
    executions.some((execution) => execution.eventId === eventId),
  );
  const deliver = dispatch.getMockImplementation()!;
  dispatch
    .mockImplementation(async (work) => {
      const execution = await deliver(work);
      executions.push({ eventId: work.eventId, id: execution.id });
      return execution;
    })
    .mockRejectedValueOnce(new Error("Transient failure"));

  service.wakeCustomerWork(item.taskId);
  await jest.advanceTimersByTimeAsync(0);
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 1 },
  ]);
  const otherExecution = { eventId: item.eventId, id: "other-worker" };
  executions.push(otherExecution);

  await jest.runAllTimersAsync();
  expect(executions).toEqual([otherExecution]);
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 1 },
  ]);
});

it("retries a transient queue read on the addressed task", async () => {
  const { service, intake, dispatch } = fixture();
  const other = {
    ...item,
    eventId: randomUUID(),
    taskId: randomUUID(),
    preparationFailures: 0,
  };
  const initialQueue = [other, ...(await intake.listPendingWork())];
  let queue = initialQueue;
  const executions: { eventId: string; id: string; state: string }[] = [];
  intake.listPendingWork
    .mockImplementation(
      async ({ taskId, limit }: { taskId?: string; limit?: number } = {}) =>
        queue
          .filter((work) => taskId === undefined || work.taskId === taskId)
          .slice(0, limit),
    )
    .mockRejectedValueOnce(new Error("Temporary database outage"));
  const deliver = dispatch.getMockImplementation()!;
  dispatch.mockImplementation(async (work) => {
    const execution = await deliver(work);
    executions.push({ eventId: work.eventId, ...execution });
    queue = queue.filter((pending) => pending.eventId !== work.eventId);
    return execution;
  });

  service.wakeCustomerWork(item.taskId);
  await jest.advanceTimersByTimeAsync(0);
  expect(queue).toEqual(initialQueue);
  expect(executions).toEqual([]);

  await jest.runAllTimersAsync();
  expect(executions).toEqual([
    { eventId: item.eventId, id: "execution", state: "delivered" },
  ]);
  await expect(intake.listPendingWork()).resolves.toEqual([other]);
});

it("finishes an order reply after a restart when cron picks up its last preparation retry", async () => {
  const { service, intake, dispatch, closed } = fixture();
  for (let previous = 0; previous < 3; previous++) {
    await intake.retryPreparation(item.eventId, previous, 0);
  }
  await expect(intake.listPendingWork()).resolves.toEqual([
    { ...item, preparationFailures: 3 },
  ]);
  intake.deliverEmployeeTrainingFailure.mockResolvedValue(false);
  dispatch.mockRejectedValue(new Error("Unavailable before generation"));
  await expect(service.drain()).resolves.toBe(true);
  expect(closed).toEqual([{ eventId: item.eventId, failed: true }]);
  await expect(intake.listPendingWork()).resolves.toEqual([]);
  await expect(service.drain()).resolves.toBe(false);
});
