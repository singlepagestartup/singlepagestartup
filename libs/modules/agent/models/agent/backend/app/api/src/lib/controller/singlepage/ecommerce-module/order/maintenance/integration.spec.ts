/**
 * BDD Suite: scheduled order checks and cleanup
 * Given orders from different lifecycle stages
 * When the agent checks payments or removes abandoned orders
 * Then each eligible payment is checked and recoverable orders remain available.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { eq, inArray } from "drizzle-orm";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
  type FindServiceProps,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { createService as createOrders } from "@sps/ecommerce/models/order/backend/app/api/src/lib/bootstrap";
import type { Service } from "../../../../../service";
import { Handler as Check } from "../check";
import { Handler as Cleanup } from "../delete-canceled";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  RBAC_SECRET_KEY: "test-agent",
}));

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

type Row = typeof Order.$inferInsert & { id: string };

async function exercise(
  rows: Row[],
  action: (fixture: {
    check: () => Promise<string[]>;
    cleanup: () => Promise<void>;
    remaining: () => Promise<{ id: string; status: string }[]>;
  }) => Promise<void>,
  paidBeforeCleanup?: string,
) {
  const orders = createOrders(createAppAssembly());
  const ids = rows.map(({ id }) => id);
  const rollback = new Error("Rollback scheduled payment fixtures");
  const checked: { path: string; method: string; key: string | null }[] = [];
  const network = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, init) => {
      const request = new Request(url, init);
      checked.push({
        path: new URL(request.url).pathname,
        method: request.method,
        key: request.headers.get("X-RBAC-SECRET-KEY"),
      });
      return Response.json({ data: { ok: true } });
    });
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      await tx.insert(Order).values(rows);
      // Scope the real repository to this run. Other orders in the development database are never candidates.
      const order = {
        async find({ params }: FindServiceProps) {
          const selected = await orders.find({
            params: {
              ...params,
              filters: {
                ...params?.filters,
                and: [
                  ...(params?.filters?.and ?? []),
                  { column: "id", method: "inArray", value: ids },
                ],
              },
            },
          });
          if (paidBeforeCleanup) {
            await tx
              .update(Order)
              .set({ status: "paid" })
              .where(eq(Order.id, paidBeforeCleanup));
          }
          return selected;
        },
        deleteCanceledWithoutPayment:
          orders.deleteCanceledWithoutPayment.bind(orders),
      };
      const service = {
        modules: { ecommerce: { order } },
      } as unknown as Service;
      const app = new Hono();
      app.post("/check", (c, next) => new Check(service).execute(c, next));
      app.post("/cleanup", (c, next) => new Cleanup(service).execute(c, next));
      async function post(url: string) {
        const response = await app.request(url, { method: "POST" });
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ data: { ok: true } });
      }
      await action({
        check: async () => {
          checked.length = 0;
          await post("/check");
          for (const { method, key } of checked) {
            expect([method, key]).toEqual(["POST", "test-agent"]);
          }
          return checked.map(({ path }) => path).sort();
        },
        cleanup: () => post("/cleanup"),
        remaining: async () =>
          tx
            .select({ id: Order.id, status: Order.status })
            .from(Order)
            .where(inArray(Order.id, ids)),
      });
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    network.mockRestore();
  }
}

function checks(rows: Row[]) {
  return rows.map(({ id }) => `/api/ecommerce/orders/${id}/check`).sort();
}

function currentOrders(count: number) {
  return Array.from({ length: count }, (_, n) => ({
    id: randomUUID(),
    status: ["paying", "delivering", "requested_cancelation"][n % 3],
    type: "history",
    updatedAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
  }));
}

it("checks only the oldest 100 current orders, including deliveries and cancellation requests", async () => {
  const current = currentOrders(101);
  const older = ["new", "paid", "canceled", "canceling", "delivered"].map(
    (status) => ({
      id: randomUUID(),
      status,
      type: "history",
      updatedAt: new Date(0),
    }),
  );
  await exercise(
    [...older, ...current.slice().reverse()],
    async ({ check }) => {
      expect(await check()).toEqual(checks(current.slice(0, 100)));
    },
  );
});

it("rotates automatic failure recovery independently of a full current-order batch", async () => {
  const active = currentOrders(100);
  const failed = Array.from({ length: 101 }, (_, n) => ({
    id: randomUUID(),
    status: n % 2 ? "canceling" : "canceled",
    type: "history",
    paymentFailureCanceledAt: new Date(),
  })).sort((a, b) => a.id.localeCompare(b.id));
  const excluded = [
    { ...failed[0], id: randomUUID(), paymentFailureCanceledAt: null },
    { ...failed[0], id: randomUUID(), type: "cart" },
    { ...failed[0], id: randomUUID(), status: "paid" },
  ];
  await exercise(
    [...active, ...excluded, ...failed.slice().reverse()],
    async ({ check }) => {
      const first = checks([...active, ...failed.slice(0, 100)]);
      expect(await check()).toEqual(first);
      expect(await check()).toEqual(checks([...active, failed[100]]));
      expect(await check()).toEqual(first);
    },
  );
});

it("removes old cancellations but keeps recent, recoverable and newly paid orders", async () => {
  const cutoff = Date.now() - 48 * 60 * 60 * 1000;
  const old = {
    id: randomUUID(),
    status: "canceled",
    createdAt: new Date(cutoff - 60000),
  };
  const recoverable = {
    ...old,
    id: randomUUID(),
    paymentFailureCanceledAt: new Date(),
  };
  const recent = {
    ...old,
    id: randomUUID(),
    createdAt: new Date(cutoff + 60000),
  };
  const active = { ...old, id: randomUUID(), status: "paying" };
  const concurrent = { ...old, id: randomUUID() };
  await exercise(
    [old, recoverable, recent, active, concurrent],
    async ({ cleanup, remaining }) => {
      await cleanup();
      expect(
        Object.fromEntries(
          (await remaining()).map(({ id, status }) => [id, status]),
        ),
      ).toEqual({
        [recoverable.id]: "canceled",
        [recent.id]: "canceled",
        [active.id]: "paying",
        [concurrent.id]: "paid",
      });
    },
    concurrent.id,
  );
});
