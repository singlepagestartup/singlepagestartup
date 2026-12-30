/**
 * BDD Suite: concurrent imports on independent PostgreSQL connections.
 * Given two plans and one amount that can be used once
 * When a statement is imported twice and two plans claim the last cent
 * Then retries identify the same record and exactly one claim succeeds.
 */
import { randomUUID } from "node:crypto";
import { KV_PROVIDER } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { eq, inArray } from "drizzle-orm";
import {
  defaultAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Assignment } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Link } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";

jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));
const db = getDrizzle({});
afterAll(async () => {
  await getPostgresClient().end();
  await resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("serializes retries and competing claims without merging equal statement lines", async () => {
  const subject = createService(defaultAppAssembly);
  const { id } = await subject.create({ data: {} });
  const [unit] = await db
    .insert(Currency)
    .values({
      slug: randomUUID(),
      title: "test",
      adminTitle: "test",
      symbol: "T",
      minorUnitDigits: 2,
    })
    .returning();
  try {
    const terms = {
      currencyId: unit.id,
      purpose: "Receipt",
      direction: "income" as const,
      eventAt: "2026-03-29T09:30:00.000Z",
      amount: "0.01",
    };
    const create = (key: string) =>
      subject.billingModuleTransactionCreate.execute(id, {
        ...terms,
        key,
        state: "recorded",
      });
    const [a, b] = await Promise.all([create("a"), create("a")]);
    expect(a).toEqual(b);
    await withConsistencyTransaction(db, async () => {
      expect(await create("b")).not.toEqual(a);
      // An independent payment can reference the same currency before commit.
      const shared = await db
        .select({ id: Currency.id })
        .from(Currency)
        .where(eq(Currency.id, unit.id))
        .for("key share", { noWait: true });
      expect(shared).toEqual([{ id: unit.id }]);
    });
    const plans = await Promise.all(
      ["first", "second"].map((key) =>
        subject.billingModuleTransactionCreate.execute(id, {
          state: "planned",
          ...terms,
          key,
        }),
      ),
    );
    const claims = await Promise.allSettled(
      plans.map((plan) =>
        subject.billingModuleTransactionFindByIdPlanFulfil.execute(id, {
          key: randomUUID(),
          planId: plan.transactionId,
          transactionId: a.transactionId,
          amount: "0.01",
          complete: true,
        }),
      ),
    );
    expect(claims.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    expect(claims.find((row) => row.status === "rejected")).toMatchObject({
      reason: new Error("Conflict error. Allocation exceeds available amount"),
    });
    const page = await subject.billingModuleTransactionFind.execute(id, {});
    expect(page.count).toBe(4);
    expect(page.items.filter((item) => item.state === "done")).toHaveLength(1);
    expect(page.totals).toEqual([{ currencyId: unit.id, actual: "0.02" }]);
  } finally {
    await db.transaction(async (tx) => {
      const rows = await tx
        .delete(Assignment)
        .where(eq(Assignment.subjectId, id))
        .returning({ id: Assignment.transactionId });
      const ids = rows.map((row) => row.id);
      await tx.delete(Link).where(inArray(Link.targetTransactionId, ids));
      await tx.delete(Transaction).where(inArray(Transaction.id, ids));
      await tx.delete(Subject).where(eq(Subject.id, id));
      await tx.delete(Currency).where(eq(Currency.id, unit.id));
    });
  }
});
