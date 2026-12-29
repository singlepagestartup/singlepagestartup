/**
 * BDD Suite: customer transactions.
 * Given work payments and account transfers for multiple customers
 * When an administrator opens one customer's transactions
 * Then each page contains only that customer's active records, even without a CRM task.
 */
import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import {
  ParseQueryMiddleware,
  createAppAssembly,
  registerRecordRoute,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { KV_PROVIDER, RBAC_PRIVILEGED_CONTEXT_KEY } from "@sps/shared-utils";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { route } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as RecordLink } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";
import { Table as WalletOwner } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Party } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Funding } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database";
import { Table as StoreFunnel } from "@sps/ecommerce/relations/stores-to-crm-module-funnels/backend/repository/database";
import { Table as FunnelTask } from "@sps/crm/relations/funnels-to-tasks/backend/repository/database";
import { Configuration } from "../configuration";
import { Controller } from "./index";
import { Repository } from "../repository";
import { Service } from "../service";

const assembly = createAppAssembly();
configureSubjectRecordAccess(assembly);
const repository = new Repository(new Configuration());
const service = new Service(repository).withAppAssembly(assembly);
registerRecordRoute(route, repository.configuration.repository);
const controller = new Controller(service);
const app = new Hono<{
  Variables: { [RBAC_PRIVILEGED_CONTEXT_KEY]: boolean };
}>();
app.use(async (context, next) => {
  context.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
  await next();
});
app.use(new ParseQueryMiddleware().init());
for (const { method, path, handler } of controller.httpRoutes)
  app.on(method, path, handler);

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

async function list(subjectId: string, offset = 0) {
  const params = new URLSearchParams({
    "filters[and]": JSON.stringify([
      { column: "subjectId", method: "eq", value: subjectId },
    ]),
    "orderBy[and]": JSON.stringify([{ column: "createdAt", method: "asc" }]),
    limit: "11",
    offset: String(offset),
  });
  const result = await app.request("/participants?" + params);
  expect(result.status).toBe(200);
  return (await result.json()).data;
}

type Tx = NonNullable<
  NonNullable<ReturnType<typeof consistencyContext.getStore>>["database"]
>;
async function fixture(
  run: (tx: Tx, buyer: string, other: string) => Promise<void>,
) {
  const rollback = new Error("Discard transaction records");
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      const tx = consistencyContext.getStore()!.database!;
      const [buyer, other] = await tx
        .insert(Subject)
        .values([{}, {}])
        .returning();
      await run(tx, buyer.id, other.id);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function entry(
  tx: Tx,
  subjectId: string,
  variant: string,
  index: number,
  deletedAt: Date | null = null,
) {
  const [payment] = await tx
    .insert(Transaction)
    .values({
      purpose: "order",
      kind: "transfer",
      state: "posted",
      amount: "5",
    })
    .returning();
  const createdAt = new Date(Date.UTC(2026, 10, 28, 9, 0, index));
  const [link] = await tx
    .insert(RecordLink)
    .values({
      subjectId,
      transactionId: payment.id,
      variant,
      createdAt,
      updatedAt: createdAt,
      deletedAt,
      operationKey: randomUUID(),
    })
    .returning();
  return {
    id: link.id,
    transactionId: payment.id,
    variant,
    subjectId,
    createdAt: createdAt.toISOString(),
    updatedAt: createdAt.toISOString(),
    deletedAt: deletedAt?.toISOString() ?? null,
  };
}

it("paginates across work and account variants after excluding deleted links and other buyers", async () => {
  await fixture(async (tx, buyer, other) => {
    const entries: Awaited<ReturnType<typeof entry>>[] = [];
    await entry(tx, buyer, "account", 0, new Date("2026-11-29T00:00:00Z"));
    for (let i = 0; i < 17; i++) {
      await entry(tx, other, "account", 2 * i);
      entries.push(
        await entry(tx, buyer, i % 2 ? "account" : "work", 2 * i + 1),
      );
    }
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    expect(ids(await list(buyer, 5))).toEqual(ids(entries.slice(5, 16)));
    expect(ids(await list(buyer, 16))).toEqual(ids(entries.slice(16)));
  });
});

it("shows a work payment beside a transfer with no order, task or sender account owner", async () => {
  await fixture(async (tx, buyer, recipient) => {
    const work = await entry(tx, buyer, "work", 0);
    const account = await entry(tx, buyer, "account", 1);
    const [payer, payee, external] = await tx
      .insert(Wallet)
      .values([{}, {}, {}])
      .returning();
    await tx.insert(WalletOwner).values([
      { subjectId: buyer, billingModuleWalletId: payer.id },
      { subjectId: recipient, billingModuleWalletId: payee.id },
    ]);
    for (const [transactionId, senderId] of [
      [work.transactionId, payer.id],
      [account.transactionId, external.id],
    ]) {
      await tx.insert(Party).values([
        { transactionId, variant: "sender", walletId: senderId },
        { transactionId, variant: "recipient", walletId: payee.id },
      ]);
    }
    const [store] = await tx.insert(Store).values({}).returning();
    const [funnel] = await tx
      .insert(Funnel)
      .values({
        name: "Order",
        kind: "consultation",
        bindings: { formIds: [] },
        definition: {
          initialStageId: "intake",
          stages: [
            { id: "intake", name: "Intake", instruction: "", actions: [] },
          ],
        },
      })
      .returning();
    await tx
      .insert(StoreFunnel)
      .values({ funnelId: funnel.id, storeId: store.id, slug: "consultation" });
    const [task] = await tx
      .insert(Task)
      .values({
        stageId: "intake",
        status: "active",
        openingKey: randomUUID(),
        openingDigest: randomUUID(),
      })
      .returning();
    await tx
      .insert(FunnelTask)
      .values({ taskId: task.id, funnelId: funnel.id, variant: "primary" });
    const orderId = randomUUID();
    await tx.insert(Order).values({
      id: orderId,
      type: "history",
      status: "paid",
      fulfillmentWork: {
        id: randomUUID(),
        orderId,
        storeId: store.id,
        taskId: task.id,
        customerId: buyer,
        kind: "individual-service",
        createdAt: work.createdAt,
        updatedAt: work.updatedAt,
        state: "in-progress",
        files: [],
        paid: null,
        expertArchive: null,
        deliveredAt: null,
        receiptFileId: null,
        resultFileId: null,
        paidDispatchedAt: null,
        fulfillment: [],
      },
    });
    await tx.insert(Funding).values({
      transactionId: work.transactionId,
      orderId,
      variant: "work-funding",
    });
    expect(await list(buyer)).toEqual([
      {
        ...work,
        storeId: store.id,
        senderId: buyer,
        recipientId: recipient,
        advanceRecipientId: null,
      },
      {
        ...account,
        storeId: null,
        senderId: null,
        recipientId: recipient,
        advanceRecipientId: null,
      },
    ]);
  });
});

it("rejects a grouped filter on a work receipt field outside the projection", async () => {
  const params = new URLSearchParams({
    "filters[or]": JSON.stringify([
      { column: "operationKey", method: "eq", value: randomUUID() },
    ]),
  });
  const response = await app.request("/?" + params);
  expect(response.status).toBe(400);
});
