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
  const deliverNotification = jest.fn();
  queue.reserve.mockResolvedValue([notification, receipt]);
  issue.mockRejectedValueOnce(new Error("Renderer unavailable"));

  await effects.drain({ orderIds: [order.id], deliverNotification });
  expect(deliverNotification).not.toHaveBeenCalled();
  expect(queue.acknowledge).not.toHaveBeenCalled();

  queue.states.mockResolvedValue([{ finishedAt: new Date() }]);
  await effects.drain({ orderIds: [order.id], deliverNotification });
  expect(issue).toHaveBeenLastCalledWith(order);
  expect(deliverNotification).toHaveBeenCalledWith(
    expect.objectContaining({ orderId: order.id, status: "delivering" }),
  );
  expect(queue.acknowledge.mock.calls).toEqual([[receipt], [notification]]);
  expect(queue.removeCompleted).not.toHaveBeenCalled();
});

it("releases a failed HTTP receipt attempt so the next payment check can finish it", async () => {
  const { receipt, queue, issue, effects, order } = fixture();
  const failure = new Error("Renderer unavailable");
  queue.reserve.mockResolvedValue([receipt]);
  issue.mockRejectedValueOnce(failure);

  await expect(effects.recoverReceipt(order.id)).resolves.toBeUndefined();
  expect(queue.release).toHaveBeenCalledWith(receipt);
  expect(queue.acknowledge).not.toHaveBeenCalled();

  await effects.recoverReceipt(order.id);
  expect(queue.acknowledge).toHaveBeenCalledTimes(1);
  expect(queue.acknowledge).toHaveBeenCalledWith(receipt);
});

it("prevents a worker that lost the order lease from queuing another recipient", async () => {
  const { notification, queue, effects, order } = fixture();
  const enqueue = jest.fn().mockResolvedValue(undefined);
  queue.reserve.mockResolvedValue([notification]);
  queue.states.mockResolvedValue([]);
  queue.checkpoint.mockResolvedValueOnce(false);

  await effects.drain({
    orderIds: [order.id],
    deliverNotification: async ({ enqueueOnce }) => {
      await enqueueOnce("buyer", enqueue);
    },
  });
  expect(queue.checkpoint).toHaveBeenCalledTimes(1);
  expect(enqueue).not.toHaveBeenCalled();
  expect(queue.acknowledge).not.toHaveBeenCalled();
});
