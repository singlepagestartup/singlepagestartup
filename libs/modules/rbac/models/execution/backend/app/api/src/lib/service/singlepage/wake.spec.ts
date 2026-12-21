import { Operations } from "./operations";
import { randomUUID } from "node:crypto";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import {
  InsufficientStoreWorkBalance,
  InsufficientWorkBalance,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage/billing/work-ledger";
import { Service } from "./index";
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
    hasUnfinishedOrReplyExecution: hasExecution,
    atomic: async (_key: string, run: () => Promise<unknown>) => run(),
  } as never);
  let preparationFailures = 0;
  let pending = true;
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
    ack: jest.fn(async () => {
      pending = false;
    }),
    deliverEmployeeTrainingFailure: jest.fn().mockResolvedValue(true),
    failForCustomerWalletBalance: jest.fn(async () => {
      pending = false;
      return true;
    }),
  };
  jest.spyOn(service, "modules", "get").mockReturnValue({
    crm: {
      tasksToStages: { findByIdEvent: jest.fn().mockResolvedValue(null) },
    },
    rbac: { subject: { customerWork: intake } },
  } as never);
  const dispatch = jest
    .spyOn(service, "dispatch")
    .mockImplementation(async () => {
      pending = false;
      return { id: "execution", state: "delivered" };
    });
  return { service, intake, dispatch, hasExecution };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("waits for the order transaction to commit even when opening the chat takes longer than the retry window", async () => {
  const { service, intake, dispatch } = fixture();
  const pending = intake.listPendingWork.getMockImplementation()!;
  let committed = false;
  intake.listPendingWork.mockImplementation(async () =>
    committed ? pending() : [],
  );
  const database = {
    transaction: async (run: (tx: object) => Promise<void>) => {
      await run({});
      committed = true;
    },
  };
  await withConsistencyTransaction(database as never, async () => {
    service.wakeCustomerWork(item.taskId);
    await jest.advanceTimersByTimeAsync(5000);
    expect(intake.listPendingWork).not.toHaveBeenCalled();
  });
  await jest.runAllTimersAsync();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(dispatch).toHaveBeenCalledWith(item);
});

it("does not start customer work for a rolled back order", async () => {
  const { service, intake, dispatch } = fixture();
  const database = {
    transaction: async (run: (tx: object) => Promise<void>) => {
      await run({});
      throw new Error("Order commit failed");
    },
  };
  await expect(
    withConsistencyTransaction(database as never, async () => {
      service.wakeCustomerWork(item.taskId);
    }),
  ).rejects.toThrow("Order commit failed");
  await jest.runAllTimersAsync();
  expect(intake.listPendingWork).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

it("rechecks an empty queue and recovers a pre-provider outage in the same task", async () => {
  const { service, intake, dispatch } = fixture();
  intake.listPendingWork.mockResolvedValueOnce([]);
  dispatch.mockRejectedValueOnce(
    new McpCatalogUnavailable(new Error("connection refused")),
  );
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(intake.listPendingWork.mock.calls).toEqual(
    Array(4).fill([{ limit: 1, taskId: item.taskId, includeRetryCount: true }]),
  );
  expect(intake.retryPreparation).toHaveBeenCalledTimes(1);
  expect(dispatch).toHaveBeenCalledTimes(2);
  expect(intake.deliverEmployeeTrainingFailure).not.toHaveBeenCalled();
});

it("reports a persistent MCP outage once in the employee thread before acknowledging it", async () => {
  const { service, intake, dispatch } = fixture();
  dispatch.mockRejectedValue(
    new McpCatalogUnavailable(new Error("ECONNREFUSED")),
  );
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(dispatch).toHaveBeenCalledTimes(4);
  expect(intake.retryPreparation.mock.calls.map((call) => call[2])).toEqual([
    1000, 5000, 30000,
  ]);
  expect(intake.deliverEmployeeTrainingFailure).toHaveBeenCalledTimes(1);
  expect(intake.deliverEmployeeTrainingFailure).toHaveBeenCalledWith(
    item,
    "mcp",
  );
  expect(intake.ack).toHaveBeenCalledWith({
    eventId: item.eventId,
    failed: true,
  });
});

it("leaves an unknown provider outcome to reconciliation", async () => {
  const { service, intake, dispatch } = fixture();
  dispatch.mockResolvedValue({ id: "paid", state: "unknown" });
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(intake.ack).not.toHaveBeenCalled();
  expect(intake.deliverEmployeeTrainingFailure).not.toHaveBeenCalled();
});

it.each([
  ["dispatch", "wallet-balance"],
  ["dispatch", "wallet-unavailable"],
  ["drain", "wallet-balance"],
  ["drain", "wallet-unavailable"],
] as const)(
  "publishes a metered reservation refusal through %s before generation (%s)",
  async (entry, reason) => {
    const { service, intake, dispatch } = fixture();
    dispatch.mockRestore();
    const run = jest
      .spyOn(
        service as unknown as { runPending: () => Promise<never> },
        "runPending",
      )
      .mockRejectedValue(new InsufficientWorkBalance(reason));
    if (entry === "drain") {
      await expect(service.drain()).resolves.toBe(true);
      await expect(service.drain()).resolves.toBe(false);
    } else {
      await expect(service.dispatch(item)).resolves.toEqual({
        id: item.eventId,
        state: "failed",
      });
    }
    expect(run).toHaveBeenCalledTimes(1);
    expect(intake.failForCustomerWalletBalance).toHaveBeenCalledTimes(1);
    expect(intake.failForCustomerWalletBalance).toHaveBeenCalledWith(
      item,
      reason,
    );
    expect(intake.retryPreparation).not.toHaveBeenCalled();
    expect(intake.deliverEmployeeTrainingFailure).not.toHaveBeenCalled();
  },
);

it("replays a recorded refusal without preparing new paid work", async () => {
  const { service, intake, dispatch } = fixture();
  dispatch.mockRestore();
  intake.prepareReply.mockResolvedValue({ id: item.eventId, state: "failed" });
  jest
    .spyOn(
      service as unknown as { previous: () => Promise<undefined> },
      "previous",
    )
    .mockResolvedValue(undefined);
  const prepare = jest.spyOn(Operations.prototype, "plan");
  await expect(service.dispatch(item)).resolves.toEqual({
    id: item.eventId,
    state: "failed",
  });
  expect(prepare).not.toHaveBeenCalled();
  expect(intake.failForCustomerWalletBalance).not.toHaveBeenCalled();
});

it("keeps a store funding delay pending without a second buyer refusal", async () => {
  const { service, intake, dispatch } = fixture();
  dispatch.mockRestore();
  jest
    .spyOn(
      service as unknown as { runPending: () => Promise<never> },
      "runPending",
    )
    .mockRejectedValue(new InsufficientStoreWorkBalance());
  intake.notifyStoreFundingDelay.mockResolvedValue(true);
  await expect(service.dispatch(item)).resolves.toMatchObject({
    state: "awaiting-funds",
  });
  expect(intake.failForCustomerWalletBalance).not.toHaveBeenCalled();
  expect(intake.ack).not.toHaveBeenCalled();
});

it("leaves an unsettled provider operation recoverable", async () => {
  const { service, intake, dispatch } = fixture();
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
  expect(intake.failForCustomerWalletBalance).not.toHaveBeenCalled();
  expect(intake.ack).not.toHaveBeenCalled();
});

it("does not dispatch after another worker records an execution during the backoff", async () => {
  const { service, hasExecution, dispatch, intake } = fixture();
  dispatch.mockRejectedValueOnce(new Error("Transient failure"));
  hasExecution.mockResolvedValueOnce(false).mockResolvedValue(true);
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(intake.ack).not.toHaveBeenCalled();
});

it("retries a transient queue read on the addressed task", async () => {
  const { service, intake, dispatch } = fixture();
  intake.listPendingWork.mockRejectedValueOnce(
    new Error("Temporary database outage"),
  );
  service.wakeCustomerWork(item.taskId);
  await jest.runAllTimersAsync();
  expect(dispatch).toHaveBeenCalledTimes(1);
  expect(intake.listPendingWork).toHaveBeenCalledTimes(3);
  expect(intake.listPendingWork).toHaveBeenCalledWith({
    limit: 1,
    taskId: item.taskId,
    includeRetryCount: true,
  });
});

it("finishes an order reply after a restart when cron picks up its last preparation retry", async () => {
  const { service, intake, dispatch } = fixture();
  intake.listPendingWork.mockResolvedValueOnce([
    { ...item, preparationFailures: 3 },
  ]);
  intake.deliverEmployeeTrainingFailure.mockResolvedValue(false);
  dispatch.mockRejectedValue(new Error("Unavailable before generation"));
  await service.drain();
  expect(intake.ack).toHaveBeenCalledWith({
    eventId: item.eventId,
    failed: true,
  });
  expect(intake.retryPreparation).not.toHaveBeenCalled();
});
