/**
 * BDD Suite: accepting an order and waking its employee
 * Given a pending customer request while checkout opens the conversation
 * When that transaction commits or rolls back
 * Then the employee can start once, only after the order is visible to a separate reader.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  withConsistencyTransaction,
  consistencyContext,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Service } from "../index";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it.each(["commit", "rollback"])(
  "starts work only for a committed order after a long checkout (%s)",
  async (outcome) => {
    const db = getDrizzle({});
    const orderId = randomUUID();
    const item = {
      eventId: randomUUID(),
      taskId: randomUUID(),
      storeId: randomUUID(),
      assigneeId: randomUUID(),
      assignmentRevision: 1,
      capability: "text" as const,
    };
    const service = new Service({} as never);
    service.hasUnfinishedOrReplyExecution = async () => false;
    const deliveries: { taskId: string; eventId: string }[] = [];
    const visible = async () =>
      (
        await db
          .select({ id: Order.id })
          .from(Order)
          .where(eq(Order.id, orderId))
      ).length === 1;
    let pending = true;
    jest.spyOn(service, "modules", "get").mockReturnValue({
      rbac: {
        subject: {
          customerWork: {
            listPendingWork: async ({ taskId }: { taskId: string }) =>
              pending && taskId === item.taskId ? [item] : [],
          },
        },
      },
    } as never);
    jest
      .spyOn(service, "dispatch")
      .mockImplementation(async ({ taskId, eventId }) => {
        deliveries.push({ taskId, eventId });
        pending = false;
        return { id: eventId, state: "delivered" as const };
      });
    const rollback = new Error("Checkout aborted");
    try {
      const checkout = withConsistencyTransaction(db, async () => {
        await consistencyContext
          .getStore()!
          .database!.insert(Order)
          .values({ id: orderId });
        jest.useFakeTimers({
          doNotFake: [
            "clearImmediate",
            "hrtime",
            "nextTick",
            "performance",
            "queueMicrotask",
            "setImmediate",
            "Date",
          ],
        });
        try {
          service.wakeCustomerWork(item.taskId);
          await jest.advanceTimersByTimeAsync(5000);
          expect(deliveries).toEqual([]);
        } finally {
          jest.useRealTimers();
        }
        if (outcome === "rollback") throw rollback;
      });
      if (outcome === "rollback") await expect(checkout).rejects.toBe(rollback);
      else await checkout;
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(await visible()).toBe(outcome === "commit");
      expect(deliveries).toEqual(
        outcome === "commit"
          ? [{ taskId: item.taskId, eventId: item.eventId }]
          : [],
      );
    } finally {
      jest.restoreAllMocks();
      await db.delete(Order).where(eq(Order.id, orderId));
    }
  },
);
