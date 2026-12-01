import { randomUUID } from "node:crypto";
import { inArray, eq } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { KV_PROVIDER, RBAC_JWT_SECRET } from "@sps/shared-utils";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Funds } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import {
  createAppAssembly,
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Operation } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Balance } from "@sps/rbac/relations/subjects-to-billing-module-currencies/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

import { Table as TaskTransactions } from "@sps/crm/relations/tasks-to-billing-module-transactions/backend/repository/database";
import { Table as SubjectTransactions } from "@sps/rbac/relations/subjects-to-billing-module-transactions/backend/repository/database";

const service = createService(createAppAssembly());
const storeId = randomUUID(),
  currencyId = randomUUID(),
  taskId = randomUUID();
const senderId = randomUUID(),
  recipientId = randomUUID(),
  providerSubjectId = randomUUID();
const input = {
  storeId,
  currencyId,
  taskId,
  senderId,
  recipientId,
  actorId: senderId,
  operationKey: "last-balance",
  purpose: "agent-work",
  amount: "40",
  budget: "100",
};

beforeAll(async () => {
  const db = getDrizzle({});
  await db.insert(Store).values({ id: storeId });
  await db
    .insert(Currency)
    .values({ id: currencyId, title: "Integration credits", symbol: "SPS" });
  await db
    .insert(Subject)
    .values([senderId, recipientId, providerSubjectId].map((id) => ({ id })));
  await db.insert(Balance).values({
    subjectId: senderId,
    billingModuleCurrencyId: currencyId,
    amount: "50",
  });
});
it("pages through every receipt even when wallet operations share a timestamp", async () => {
  const historyStore = randomUUID();
  const db = getDrizzle({});
  await db.insert(Store).values({ id: historyStore });
  try {
    const receipts = await db
      .insert(Operation)
      .values(
        Array.from({ length: 103 }, (_, i) => ({
          currencyId,
          amount: "1",
          purpose: "history",
          kind: "transfer" as const,
          state: "posted" as const,
        })),
      )
      .returning({ id: Operation.id });
    await db
      .insert(TaskTransactions)
      .values(receipts.map(({ id }) => ({ id, transactionId: id, taskId })));
    await db.insert(SubjectTransactions).values(
      receipts.map(({ id }, i) => ({
        id,
        transactionId: id,
        storeId: historyStore,
        actorId: senderId,
        senderId,
        recipientId,
        operationKey: String(i),
      })),
    );
    const owners = service.module.subjectsToBillingModuleWallets;
    const senderWalletId = await owners.ensureDefaultWallet(senderId);
    const recipientWalletId = await owners.ensureDefaultWallet(recipientId);
    await db.insert(Parties).values(
      receipts.map((receipt) => ({
        transactionId: receipt.id,
        senderWalletId,
        recipientWalletId,
        currencyId,
      })),
    );
    const ledger = service.module.subjectsToBillingModuleTransactions;
    const first = await ledger.history(historyStore);
    expect(first.items).toHaveLength(100);
    if (!first.nextCursor) throw new Error("Expected a second ledger page");
    const second = await ledger.history(historyStore, first.nextCursor);
    expect(second.items).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.items, ...second.items].map((row) => row.id)).size,
    ).toBe(103);
    expect((await ledger.history(storeId, first.nextCursor)).items).toEqual([]);
  } finally {
    await db
      .delete(Operation)
      .where(
        inArray(
          Operation.id,
          db
            .select({ id: SubjectTransactions.transactionId })
            .from(SubjectTransactions)
            .where(eq(SubjectTransactions.storeId, historyStore)),
        ),
      );
    await db.delete(Store).where(eq(Store.id, historyStore));
  }
});
afterAll(async () => {
  const db = getDrizzle({});
  await db
    .delete(Operation)
    .where(
      inArray(
        Operation.id,
        db
          .select({ id: SubjectTransactions.transactionId })
          .from(SubjectTransactions)
          .where(eq(SubjectTransactions.storeId, storeId)),
      ),
    );
  await db
    .delete(Balance)
    .where(eq(Balance.billingModuleCurrencyId, currencyId));
  await db
    .delete(Subject)
    .where(inArray(Subject.id, [senderId, recipientId, providerSubjectId]));
  await db.delete(Store).where(eq(Store.id, storeId));
  await db.delete(Currency).where(eq(Currency.id, currencyId));
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

it("serializes last-balance reservations, posts each transfer once and releases the unused amount", async () => {
  const ledger = service.workLedger;
  const outcomes = await Promise.allSettled([
    ledger.reserve(input),
    ledger.reserve({ ...input, operationKey: "second" }),
  ]);
  expect(outcomes.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  const winner = outcomes.find((row) => row.status === "fulfilled");
  if (winner?.status !== "fulfilled")
    throw new Error("Expected one reservation");
  const reservationKey = winner.value.operationKey;
  await expect(
    ledger.reservationById(storeId, winner.value.id),
  ).resolves.toMatchObject({ operationKey: reservationKey });
  await expect(
    ledger.reservationById(randomUUID(), winner.value.id),
  ).rejects.toThrow("Not found");

  const claim = {
    storeId,
    reservationKey,
    recipientId,
    providerSubjectId,
    workAmount: "26",
    providerAmount: "20",
  };
  const [first, retry] = await Promise.all([
    ledger.settle(claim),
    ledger.settleByReservationId({
      storeId,
      reservationId: winner.value.id,
      recipientId,
      providerSubjectId,
      workAmount: claim.workAmount,
      providerAmount: claim.providerAmount,
    }),
  ]);
  expect(first.map((x) => x.id)).toEqual(retry.map((x) => x.id));
  await expect(ledger.reservationById(storeId, first[0].id)).rejects.toThrow(
    "Not found",
  );
  await expect(
    ledger.settle({ ...claim, providerAmount: "19" }),
  ).rejects.toThrow("Conflict");
  const owners = service.module.subjectsToBillingModuleWallets;
  const source = await owners.defaultWallet(senderId);
  const destination = await owners.defaultWallet(recipientId);
  expect(source).not.toBe(senderId);
  expect(destination).not.toBe(recipientId);
  const links = await service.modules.billing.transactionsToWallets.find({
    params: {
      filters: {
        and: [{ column: "transactionId", method: "eq", value: first[0].id }],
      },
    },
  });
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject({
    senderWalletId: source,
    recipientWalletId: destination,
    currencyId,
  });
  const wallets = service.module.subjectsToBillingModuleCurrencies;
  const totals = await Promise.all(
    [senderId, recipientId, providerSubjectId].map((id) =>
      wallets.total(id, currencyId),
    ),
  );
  expect(totals.map(Number)).toEqual([24, 6, 20]);
  const followup = await ledger.reserve({
    ...input,
    operationKey: "followup",
    amount: "24",
  });
  expect(
    (await ledger.releaseByReservationId(storeId, followup.id))?.state,
  ).toBe("released");
  const transfer = { ...input, operationKey: "new-transfer", amount: "24" };
  const { budget, ...terms } = transfer;
  expect((await ledger.transfer(terms)).id).toEqual(
    (await ledger.transfer(terms)).id,
  );
  await expect(ledger.transfer({ ...terms, amount: "1" })).rejects.toThrow(
    "Conflict",
  );
});

it("credits a targeted advance once and returns its unused part on settlement", async () => {
  const payer = randomUUID(),
    task = randomUUID();
  const db = getDrizzle({});
  await db.insert(Subject).values({ id: payer });
  await db.insert(Balance).values({
    subjectId: payer,
    billingModuleCurrencyId: currencyId,
    amount: "45",
  });
  try {
    const ledger = service.workLedger;
    const attempt = {
      ...input,
      senderId: payer,
      actorId: payer,
      taskId: task,
      operationKey: "prepaid",
    };
    await ledger.reserve(attempt);
    const transfer = {
      storeId,
      currencyId,
      taskId: task,
      senderId: payer,
      actorId: payer,
      recipientId: providerSubjectId,
      operationKey: "deposit",
      purpose: "provider-advance",
      amount: "30",
    };
    const advance = await ledger.advance(transfer, "prepaid");
    expect((await ledger.advance(transfer, "prepaid")).id).toEqual(advance.id);
    const claim = {
      storeId,
      reservationKey: "prepaid",
      recipientId,
      providerSubjectId,
      workAmount: "26",
      providerAmount: "20",
    };
    const receipts = await ledger.settle(claim);
    expect(receipts.map((row) => [row.purpose, Number(row.amount)])).toEqual([
      ["agent-work", 6],
      ["unused-provider-advance", 10],
    ]);
    expect((await ledger.settle(claim)).map((row) => row.id)).toEqual(
      receipts.map((row) => row.id),
    );
    expect(
      Number(
        await service.module.subjectsToBillingModuleCurrencies.total(
          payer,
          currencyId,
        ),
      ),
    ).toBe(19);
  } finally {
    await db
      .delete(Operation)
      .where(
        inArray(
          Operation.id,
          db
            .select({ id: TaskTransactions.transactionId })
            .from(TaskTransactions)
            .where(eq(TaskTransactions.taskId, task)),
        ),
      );
    await db.delete(Balance).where(eq(Balance.subjectId, payer));
    await db.delete(Subject).where(eq(Subject.id, payer));
  }
});

it("shares the run and task ceilings across paid steps and funding wallets", async () => {
  const task = randomUUID(),
    eventId = randomUUID();
  const payers = [randomUUID(), randomUUID()];
  const db = getDrizzle({});
  await db.insert(Subject).values(payers.map((id) => ({ id })));
  await db.insert(Balance).values(
    payers.map((subjectId) => ({
      subjectId,
      billingModuleCurrencyId: currencyId,
      amount: "80",
    })),
  );
  try {
    const base = {
      ...input,
      taskId: task,
      amount: "20",
      budget: "50",
      runBudget: "25",
      eventId,
    };
    const candidates = payers.map((payer, i) => ({
      ...base,
      senderId: payer,
      actorId: payer,
      operationKey: `run-step-${i}`,
    }));
    const claims = await Promise.allSettled(
      candidates.map((candidate) => service.workLedger.reserve(candidate)),
    );
    const winner = claims.findIndex((claim) => claim.status === "fulfilled");
    expect(claims.filter((claim) => claim.status === "fulfilled")).toHaveLength(
      1,
    );
    expect(claims[1 - winner]).toMatchObject({
      status: "rejected",
      reason: expect.objectContaining({
        message: expect.stringContaining("Run spending limit"),
      }),
    });
    await expect(
      service.workLedger.reserve({ ...candidates[winner], runBudget: "24" }),
    ).rejects.toThrow("terms changed");
    await service.workLedger.reserve({
      ...candidates[1 - winner],
      operationKey: "different-event",
      amount: "25",
      eventId: randomUUID(),
    });
    await expect(
      service.workLedger.reserve({
        ...candidates[winner],
        operationKey: "over-task",
        amount: "6",
        eventId: randomUUID(),
      }),
    ).rejects.toThrow("Task spending limit");
  } finally {
    await db
      .delete(Operation)
      .where(
        inArray(
          Operation.id,
          db
            .select({ id: TaskTransactions.transactionId })
            .from(TaskTransactions)
            .where(eq(TaskTransactions.taskId, task)),
        ),
      );
    await db.delete(Balance).where(inArray(Balance.subjectId, payers));
    await db.delete(Subject).where(inArray(Subject.id, payers));
  }
});

it("shows the seller 8 spent from a reservation of 12 separately from the buyer payment of 15 after funding changes", async () => {
  const db = getDrizzle({});
  const complete = new Error("fixture rollback");
  await expect(
    withConsistencyTransaction(db, async () => {
      const db = consistencyContext.getStore()!.database!;
      const orderId = randomUUID();
      await db
        .insert(Order)
        .values({ id: orderId, type: "history", status: "paid" });
      const owners = service.module.subjectsToBillingModuleWallets;
      const assignments =
        service.modules.ecommerce.storesToBillingModuleWallets;
      const wallets = service.modules.billing.wallet;
      const [opening, next] = await db
        .insert(Wallet)
        .values([{}, {}])
        .returning();
      for (const wallet of [opening, next]) {
        await wallets.updateCurrencyPolicy(wallet.id, "single", [currencyId]);
        await owners.create({
          data: {
            billingModuleWalletId: wallet.id,
            subjectId: senderId,
            variant: "secondary",
          },
        });
      }
      await db
        .insert(Funds)
        .values({ walletId: opening.id, currencyId, amount: "12" });
      const assigned = await assignments.assign({
        storeId,
        walletId: opening.id,
        role: "work-funding",
        currencyId,
      });
      const task = {
        storeId,
        taskId,
        orderIds: [orderId],
        payer: "store-owner" as const,
        payerId: senderId,
        recipientId,
        providerSubjectId,
        currencyId,
      };
      const providerWalletId =
        await owners.ensureDefaultWallet(providerSubjectId);
      const selected = await service.workPayment.select(task);
      expect(selected.workFunding).toMatchObject({
        payerWalletId: opening.id,
        assignmentId: assigned.id,
        precision: 2,
        provider: { subjectId: providerSubjectId, walletId: providerWalletId },
        orderId,
      });
      const reservationKey = randomUUID(),
        ledger = service.workLedger;
      const held = await ledger.reserve({
        ...input,
        operationKey: reservationKey,
        amount: "12",
        workFunding: selected.workFunding,
      });
      const [other] = await db
        .insert(Currency)
        .values({ title: "Other", symbol: "O", slug: randomUUID() })
        .returning();
      await expect(
        wallets.updateCurrencyPolicy(providerWalletId, "single", [other.id]),
      ).rejects.toThrow("open obligation");
      await expect(
        ledger.settle({
          storeId,
          reservationKey,
          recipientId,
          workAmount: "8",
          providerSubjectId: randomUUID(),
          providerAmount: "3",
        }),
      ).rejects.toThrow("differs from funded work");
      const { budget, ...payment } = input;
      await ledger.advance(
        {
          ...payment,
          operationKey: randomUUID(),
          amount: "5",
          purpose: "provider-advance",
          recipientId: providerSubjectId,
        },
        reservationKey,
      );
      await assignments.assign({
        storeId,
        walletId: next.id,
        role: "work-funding",
        currencyId,
      });
      const following = await service.workPayment.select(task);
      expect(following.workFunding.payerWalletId).toBe(next.id);
      const settlement = {
        storeId,
        reservationKey,
        recipientId,
        workAmount: "8",
        providerSubjectId,
        providerAmount: "3",
      };
      await ledger.settle(settlement);
      await ledger.settle(settlement);
      const posted = await service.modules.billing.transaction.findById({
        id: held.id,
      });
      expect(posted?.state).toBe("settled");
      expect(posted?.settlement?.workAmount).toBe("8");
      const assignmentsForOrder =
        await service.modules.ecommerce.ordersToBillingModuleTransactions.find({
          params: {
            filters: {
              and: [{ column: "orderId", method: "eq", value: orderId }],
            },
          },
        });
      expect(assignmentsForOrder).toHaveLength(1);
      expect(assignmentsForOrder[0]).toMatchObject({
        transactionId: held.id,
        purpose: "work-expense",
      });
      expect(Number(assignmentsForOrder[0].amount)).toBe(8);
      expect(
        await service.modules.billing.walletsToCurrencies.total(
          opening.id,
          currencyId,
        ),
      ).toBe("4");
      expect(
        await service.modules.billing.walletsToCurrencies.total(
          next.id,
          currencyId,
        ),
      ).toBe("0");
      const { billing, ecommerce } = service.modules;
      const intent = await billing.paymentIntent.create({
        data: { amount: 15, type: "one_off", status: "processing" },
      });
      const invoice = await billing.invoice.create({
        data: { amount: 15, status: "open", provider: "dummy" },
      });
      await billing.paymentIntentsToInvoices.create({
        data: { paymentIntentId: intent.id, invoiceId: invoice.id },
      });
      await billing.paymentIntentsToCurrencies.create({
        data: { paymentIntentId: intent.id, currencyId },
      });
      await billing.paymentIntent.settlePayment({
        invoiceId: invoice.id,
        provider: "dummy",
        amount: 15,
      });
      await ecommerce.ordersToBillingModulePaymentIntents.create({
        data: { orderId, billingModulePaymentIntentId: intent.id },
      });
      await ecommerce.ordersToBillingModuleCurrencies.create({
        data: { orderId, billingModuleCurrencyId: currencyId, amount: "15" },
      });
      await ecommerce.storesToOrders.create({ data: { storeId, orderId } });
      await service.module.subjectsToEcommerceModuleOrders.create({
        data: { subjectId: recipientId, ecommerceModuleOrderId: orderId },
      });
      await service.module.subjectsToEcommerceModuleStores.create({
        data: {
          subjectId: senderId,
          ecommerceModuleStoreId: storeId,
          variant: "owner",
        },
      });
      async function session(subjectId: string) {
        const identity = await service.module.identity.create({
          data: { email: randomUUID() + "@example.test" },
        });
        await service.module.subjectsToIdentities.create({
          data: { subjectId, identityId: identity.id },
        });
        return signJwt(
          { subjectId, type: "access", lifetimeInSeconds: 300 },
          RBAC_JWT_SECRET!,
        );
      }
      const command = { operation: "orderPayments", orderId } as const;
      const accounts = service.walletAccounts;
      const sellerHistory = await accounts.execute(
        senderId,
        await session(senderId),
        { ...command, storeId },
      );
      const purchaseRow = expect.objectContaining({
        purpose: "purchase",
        source: "external",
        receiptId: invoice.id,
        amount: "15",
      });
      expect(sellerHistory).toHaveLength(2);
      expect(sellerHistory).toEqual(
        expect.arrayContaining([
          purchaseRow,
          expect.objectContaining({
            purpose: "work-expense",
            source: "wallet",
            receiptId: held.id,
            amount: "8",
          }),
        ]),
      );
      const buyerToken = await session(recipientId);
      expect(await accounts.execute(recipientId, buyerToken, command)).toEqual([
        purchaseRow,
      ]);
      await expect(
        accounts.execute(recipientId, buyerToken, { ...command, storeId }),
      ).rejects.toThrow("Store ownership required");
      await expect(
        accounts.execute(
          providerSubjectId,
          await session(providerSubjectId),
          command,
        ),
      ).rejects.toThrow("Purchase is unavailable");
      throw complete;
    }),
  ).rejects.toBe(complete);
});
