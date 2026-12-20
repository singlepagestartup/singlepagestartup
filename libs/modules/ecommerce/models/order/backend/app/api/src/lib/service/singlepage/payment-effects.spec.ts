import { randomUUID } from "node:crypto";
import { OrderPaymentEffects } from "./payment-effects";
import type { Service } from ".";

function fixture() {
  const orderId = randomUUID();
  const channelId = randomUUID();
  const order = { id: orderId };
  const receipt = {
    channelId,
    key: `receipt:${orderId}`,
    receipt: randomUUID(),
    payload: JSON.stringify({ kind: "receipt", orderId }),
  };
  const notification = {
    channelId,
    key: `notification:${orderId}`,
    receipt: randomUUID(),
    payload: JSON.stringify({
      kind: "notification",
      orderId,
      status: "delivering",
      scheduled: [],
    }),
  };
  const queue = {
    reserve: jest.fn(),
    start: jest.fn().mockResolvedValue(true),
    states: jest.fn().mockResolvedValue([{ finishedAt: null }]),
    checkpoint: jest.fn().mockResolvedValue(true),
    acknowledge: jest.fn().mockResolvedValue(true),
    release: jest.fn().mockResolvedValue(true),
    removeCompleted: jest.fn().mockResolvedValue(0),
  };
  const issue = jest.fn().mockResolvedValue(undefined);
  const effects = new OrderPaymentEffects({
    repository: {
      db: { transaction: (run: () => Promise<unknown>) => run() },
    },
    findById: jest.fn().mockResolvedValue(order),
    modules: {
      broadcast: {
        channel: {
          find: jest.fn().mockResolvedValue([{ id: channelId }]),
          queue,
        },
      },
    },
    receipts: { issue },
  } as unknown as Service);
  return { order, receipt, notification, queue, issue, effects };
}

it("keeps fulfillment notification pending after a receipt failure and delivers it when rendering recovers", async () => {
  const { receipt, notification, queue, issue, effects, order } = fixture();
  const delivered: { orderId: string; status: string; receiptReady: boolean }[] = [];
  const deliverNotification = async ({ orderId, status }: { orderId: string; status: string }) => {
    delivered.push({ orderId, status, receiptReady: issuedReceipts.some((receipt) => receipt.id === orderId) });
  };
  const historyKey = `receipt:${randomUUID()}`;
  const historyFinishedAt = new Date(0);
  const finishedAtByKey = new Map<string, Date | null>([
    [receipt.key, null],
    [notification.key, null],
    [historyKey, historyFinishedAt],
  ]);
  // The next drain represents a retry after the previous leases expire.
  queue.reserve.mockImplementation(async () =>
    [notification, receipt].filter(({ key }) => finishedAtByKey.get(key) === null),
  );
  queue.states.mockImplementation(async (_channelId: string, keys: string[]) =>
    keys
      .filter((key) => finishedAtByKey.has(key))
      .map((key) => ({ finishedAt: finishedAtByKey.get(key) })),
  );
  queue.acknowledge.mockImplementation(async ({ key }: typeof receipt) => {
    finishedAtByKey.set(key, new Date());
    return true;
  });
  queue.removeCompleted.mockImplementation(async () =>
    finishedAtByKey.delete(historyKey) ? 1 : 0,
  );
  const issuedReceipts: (typeof order)[] = [];
  issue.mockImplementation(async (issuedOrder: typeof order) => {
    issuedReceipts.push(issuedOrder);
  });
  issue.mockRejectedValueOnce(new Error("Renderer unavailable"));

  await effects.drain({ orderIds: [order.id], deliverNotification });
  expect(issuedReceipts).toEqual([]);
  expect(delivered).toEqual([]);
  expect(finishedAtByKey.get(receipt.key)).toBeNull();
  expect(finishedAtByKey.get(notification.key)).toBeNull();

  await effects.drain({ orderIds: [order.id], deliverNotification });
  expect(issuedReceipts).toEqual([order]);
  expect(delivered).toEqual([{ orderId: order.id, status: "delivering", receiptReady: true }]);
  expect(finishedAtByKey.get(receipt.key)).toBeInstanceOf(Date);
  expect(finishedAtByKey.get(notification.key)).toBeInstanceOf(Date);
  expect(finishedAtByKey.get(historyKey)).toEqual(historyFinishedAt);
});

it("releases a failed HTTP receipt attempt so the next payment check can finish it", async () => {
  const { receipt, queue, issue, effects, order } = fixture();
  let state: "pending" | "leased" | "completed" = "pending";
  const ownsLease = (job: typeof receipt) =>
    state === "leased" &&
    job.channelId === receipt.channelId &&
    job.key === receipt.key &&
    job.receipt === receipt.receipt;
  queue.reserve.mockImplementation(async () => {
    if (state !== "pending") {
      return [];
    }
    state = "leased";
    return [receipt];
  });
  queue.release.mockImplementation(async (job: typeof receipt) => {
    if (!ownsLease(job)) {
      return false;
    }
    state = "pending";
    return true;
  });
  queue.acknowledge.mockImplementation(async (job: typeof receipt) => {
    if (!ownsLease(job)) {
      return false;
    }
    state = "completed";
    return true;
  });
  const issuedReceipts: (typeof order)[] = [];
  issue.mockImplementation(async (issuedOrder: typeof order) => {
    issuedReceipts.push(issuedOrder);
  });
  issue.mockRejectedValueOnce(new Error("Renderer unavailable"));

  await expect(effects.recoverReceipt(order.id)).resolves.toBeUndefined();
  expect(state).toBe("pending");
  expect(issuedReceipts).toEqual([]);

  await effects.recoverReceipt(order.id);
  expect(state).toBe("completed");
  expect(issuedReceipts).toEqual([order]);
});

it("prevents a worker that lost the order lease from queuing another recipient", async () => {
  const { notification, queue, effects, order } = fixture();
  const queuedRecipients: string[] = [];
  let finishedAt: Date | null = null;
  queue.reserve.mockResolvedValue([notification]);
  queue.states.mockResolvedValue([]);
  queue.checkpoint.mockResolvedValueOnce(true).mockResolvedValue(false);
  queue.acknowledge.mockImplementation(async () => {
    finishedAt = new Date();
    return true;
  });

  await effects.drain({
    orderIds: [order.id],
    deliverNotification: async ({ enqueueOnce }) => {
      await enqueueOnce("seller", async () => {
        queuedRecipients.push("seller");
      });
      await enqueueOnce("buyer", async () => {
        queuedRecipients.push("buyer");
      });
    },
  });
  expect(queuedRecipients).toEqual(["seller"]);
  expect(finishedAt).toBeNull();
});
