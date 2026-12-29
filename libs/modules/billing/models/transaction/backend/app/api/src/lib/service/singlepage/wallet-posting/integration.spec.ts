import { purgeFixture } from "../../../../../../../../../../../../../tools/testing/purge-fixture";
import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { eq, inArray, ne, or } from "drizzle-orm";
import {
  consistencyContext,
  createAppAssembly,
  defaultAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { serviceBootstrap as walletBootstrap } from "@sps/billing/models/wallet/backend/app/api/src/lib/bootstrap";
import { Service as WalletService } from "@sps/billing/models/wallet/backend/app/api/src/lib/service";
import { serviceBootstrap } from "../../../bootstrap";
import { Service as TransactionService } from "../../index";
import { createServices } from "@sps/billing/backend/app/api/src/lib/services";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Intent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as IntentInvoices } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Denomination } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import { Table as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { Table as Parties } from "@sps/billing/relations/transactions-to-wallets/backend/repository/database";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import type { IWalletPosting } from "@sps/billing/models/transaction/sdk/model";

const db = getDrizzle({});
const billing = createServices(defaultAppAssembly);
const createdWallets: string[] = [];
const createdCurrencies: string[] = [];
async function currency(digits: number) {
  const [currency] = await db
    .insert(Currency)
    .values({
      slug: randomUUID(),
      symbol: "T",
      adminTitle: "test",
      title: "test",
      minorUnitDigits: digits,
    })
    .returning();
  createdCurrencies.push(currency.id);
  return currency.id;
}
async function wallet(currencyIds: string[]) {
  const [row] = await db.insert(Wallet).values({}).returning();
  createdWallets.push(row.id);
  await billing.wallet.updateCurrencyPolicy(row.id, currencyIds);
  return row.id;
}
async function invoiceLinks(transactionIds: string[]) {
  if (!transactionIds.length) return [];
  return billing.invoicesToTransactions.find({
    params: {
      filters: {
        and: [
          { column: "transactionId", method: "inArray", value: transactionIds },
        ],
      },
    },
  });
}
async function documents(transactionId: string) {
  const links = await invoiceLinks([transactionId]);
  return db
    .select({
      intentId: Intent.id,
      intentStatus: Intent.status,
      currencyId: Intent.checkoutCurrencyId,
      invoiceId: Invoice.id,
      invoiceStatus: Invoice.status,
      provider: Invoice.provider,
      paymentUrl: Invoice.paymentUrl,
    })
    .from(Invoice)
    .innerJoin(IntentInvoices, eq(IntentInvoices.invoiceId, Invoice.id))
    .innerJoin(Intent, eq(Intent.id, IntentInvoices.paymentIntentId))
    .where(
      inArray(
        Invoice.id,
        links.map((link) => link.invoiceId),
      ),
    );
}
function transfer(
  senderWalletId: string,
  recipientWalletId: string,
  currencyId: string,
  amount: string,
): IWalletPosting {
  return {
    senderWalletId,
    recipientWalletId,
    currencyId,
    amount,
    operationType: "transfer",
    operationKey: randomUUID(),
    purpose: "transfer",
    movements: [
      {
        fromWalletId: senderWalletId,
        toWalletId: recipientWalletId,
        currencyId,
        amount,
      },
    ],
    charges: [],
  };
}
afterEach(async () => {
  const rows = await db
    .select({ id: Denomination.transactionId })
    .from(Denomination)
    .where(inArray(Denomination.currencyId, createdCurrencies));
  const ids = rows.map(({ id }) => id);
  await db
    .delete(TransactionLinks)
    .where(
      or(
        inArray(TransactionLinks.sourceTransactionId, ids),
        inArray(TransactionLinks.targetTransactionId, ids),
      ),
    );
  const invoices = (await invoiceLinks(ids)).map((link) => link.invoiceId);
  await db
    .delete(Intent)
    .where(
      inArray(
        Intent.id,
        db
          .select({ id: IntentInvoices.paymentIntentId })
          .from(IntentInvoices)
          .where(inArray(IntentInvoices.invoiceId, invoices)),
      ),
    );
  await db.delete(Invoice).where(inArray(Invoice.id, invoices));
  await db.delete(Transaction).where(inArray(Transaction.id, ids));
  await db.delete(Balance).where(inArray(Balance.walletId, createdWallets));
  await db.delete(Wallet).where(inArray(Wallet.id, createdWallets));
  await db.delete(Currency).where(inArray(Currency.id, createdCurrencies));
  createdWallets.length = 0;
  createdCurrencies.length = 0;
});
afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("uses the current project's ledger restrictions when removing an unused wallet or currency", async () => {
  const currencyId = await currency(2);
  const walletId = await wallet([currencyId]);
  class ReservedAccounts extends TransactionService {
    override async assertUnusedAccount(
      endpoint: "currencyId" | "walletId",
      id: string,
    ) {
      if (
        (endpoint === "walletId" && id === walletId) ||
        (endpoint === "currencyId" && id === currencyId)
      ) {
        throw new Error("Conflict error. Account reserved for payouts");
      }
      return super.assertUnusedAccount(endpoint, id);
    }
  }
  const project = createServices(
    createAppAssembly(({ overrideService }) => {
      overrideService(
        serviceBootstrap,
        new ReservedAccounts(billing.transaction.repository),
      );
    }),
  );
  for (const [service, ordinary, id] of [
    [project.wallet, billing.wallet, walletId],
    [project.currency, billing.currency, currencyId],
  ] as const) {
    await expect(service.delete({ id })).rejects.toThrow(
      "reserved for payouts",
    );
    await expect(service.findById({ id })).resolves.toMatchObject({
      id,
      deletedAt: null,
    });
    await ordinary.delete({ id });
    expect(await ordinary.findById({ id })).toBeFalsy();
  }
});

it("keeps an excluded wallet out of project totals and rejects a posting without changing the balance", async () => {
  const coin = await currency(2);
  const excluded = await wallet([coin]);
  const visible = await wallet([coin]);
  await billing.walletsToCurrencies.applyDelta(excluded, coin, "12");
  await billing.walletsToCurrencies.applyDelta(visible, coin, "5");
  class ProjectWallet extends WalletService {
    override readProjection(alias: string) {
      return this.selectProjection(alias, (fields) => ne(fields.id, excluded));
    }
  }
  const project = createServices(
    createAppAssembly(({ overrideService }) => {
      overrideService(
        walletBootstrap,
        new ProjectWallet(billing.wallet.repository),
      );
    }),
  );
  const accounts = project.walletsToCurrencies;
  await expect(accounts.total(excluded, coin)).resolves.toBe("0");
  await expect(accounts.total(visible, coin)).resolves.toBe("5");
  await expect(accounts.applyDelta(excluded, coin, "-1")).rejects.toThrow(
    "Not found",
  );
  await expect(billing.walletsToCurrencies.total(excluded, coin)).resolves.toBe(
    "12",
  );
});

it("excludes archived balances and wallets from totals while protecting recoverable funds", async () => {
  const currencyId = await currency(2);
  const walletId = await wallet([currencyId]);
  const accounts = billing.walletsToCurrencies;
  const rollback = new Error("Roll back the balance fixture");
  await expect(
    withConsistencyTransaction(db, async () => {
      const tx = consistencyContext.getStore()!.database!;
      await tx.insert(Balance).values([
        { walletId, currencyId, amount: "12" },
        { walletId, currencyId, amount: "0.12", deletedAt: new Date() },
      ]);
      await expect(accounts.total(walletId, currencyId)).resolves.toBe("12");
      await expect(
        accounts.checkBalancePrecision(currencyId, 0),
      ).rejects.toThrow("exceeds currency precision");
      await tx
        .update(Wallet)
        .set({ deletedAt: new Date() })
        .where(eq(Wallet.id, walletId));
      await expect(accounts.total(walletId, currencyId)).resolves.toBe("0");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});

it("posts all FX and fee movements once, at 18 places and under the caller's transaction", async () => {
  const rub = await currency(2);
  const token = await currency(18);
  const feeCurrency = await currency(8);
  const a = await wallet([rub, token, feeCurrency]);
  const bank = await wallet([rub, token]);
  const fee = await wallet([token]);
  const additionalFee = await wallet([feeCurrency]);
  const tiny = "0.000000000000000001";
  await db.insert(Balance).values([
    { walletId: a, currencyId: rub, amount: "100" },
    { walletId: bank, currencyId: token, amount: "1.000000000000000001" },
    { walletId: a, currencyId: feeCurrency, amount: "0.001" },
  ]);
  const input = transfer(a, bank, rub, "50");
  input.operationType = "exchange";
  input.movements.push(
    {
      fromWalletId: bank,
      toWalletId: a,
      currencyId: token,
      amount: "1.000000000000000001",
    },
    {
      fromWalletId: a,
      toWalletId: fee,
      currencyId: token,
      amount: tiny,
      chargeId: "trade-fee",
    },
    {
      fromWalletId: a,
      toWalletId: additionalFee,
      currencyId: feeCurrency,
      amount: "0.00000001",
      chargeId: "additional-fee",
    },
  );
  input.charges.push(
    {
      id: "trade-fee",
      currencyId: token,
      amount: tiny,
      payerWalletId: a,
      recipientWalletId: fee,
    },
    {
      id: "additional-fee",
      currencyId: feeCurrency,
      amount: "0.00000001",
      payerWalletId: a,
      recipientWalletId: additionalFee,
    },
  );
  await expect(
    withConsistencyTransaction(db, async () => {
      await billing.transaction.postWalletOperation(input);
      throw new Error("allocation failed");
    }),
  ).rejects.toThrow("allocation failed");
  expect(await billing.walletsToCurrencies.total(a, rub)).toBe("100");
  const [first, retry] = await Promise.all([
    billing.transaction.postWalletOperation(input),
    billing.transaction.postWalletOperation(input),
  ]);
  expect(retry.id).toBe(first.id);
  expect(first).not.toHaveProperty("taskId");
  await expect(
    billing.transaction.postWalletOperation(
      Object.assign({}, input, { acceptedTerms: { storeId: randomUUID() } }),
    ),
  ).rejects.toThrow("Invalid wallet operation");
  await expect(
    billing.transaction.postWalletOperation({
      ...input,
      charges: input.charges.map((charge) => ({
        ...charge,
        offerId: randomUUID(),
      })),
    }),
  ).rejects.toThrow("Invalid wallet operation");
  expect(first.walletPosting?.currencyPrecisions).toEqual({
    [token]: 18,
    [rub]: 2,
    [feeCurrency]: 8,
  });
  expect(first.walletPosting?.totals).toContainEqual({
    walletId: a,
    currencyId: token,
    debited: tiny,
    credited: "1.000000000000000001",
    net: "1",
  });
  expect(first.walletPosting?.charges[0].amount).toBe(tiny);
  expect(await billing.walletsToCurrencies.total(a, token)).toBe("1");
  expect(await billing.walletsToCurrencies.total(fee, token)).toBe(tiny);
  expect(
    await billing.walletsToCurrencies.total(additionalFee, feeCurrency),
  ).toBe("0.00000001");
  expect(
    (await billing.transaction.listWalletOperations([fee])).items.map(
      (i) => i.id,
    ),
  ).toEqual([first.id]);
  // The fee account participates in the exchange only through a token movement.
  const feeStatement = (currencyId: string) =>
    billing.transaction.listWalletOperations([fee], {
      transactionId: first.id,
      kind: "exchange",
      currencyIds: [currencyId],
      limit: 1,
    });
  expect((await feeStatement(token)).items.map((item) => item.id)).toEqual([
    first.id,
  ]);
  expect((await feeStatement(rub)).items).toEqual([]);
  expect(
    (
      await billing.transaction.listWalletOperations([a], {
        kind: "exchange",
        currencyIds: [rub],
        limit: 1,
      })
    ).items.map((row) => row.id),
  ).toEqual([first.id]);
  await expect(
    billing.transaction.postWalletOperation({
      ...input,
      purpose: "different-purpose",
    }),
  ).rejects.toThrow("different terms");
  await expect(billing.wallet.updateCurrencyPolicy(a, [rub])).rejects.toThrow(
    "open obligation",
  );
  await expect(
    billing.currency.update({ id: token, data: { minorUnitDigits: 12 } }),
  ).rejects.toThrow("precision");
});

it("counts held work and serializes concurrent debits of an explicitly selected wallet", async () => {
  const rub = await currency(2),
    usd = await currency(2);
  const a = await wallet([rub]),
    b = await wallet([rub, usd]),
    c = await wallet([usd]);
  await db
    .insert(Balance)
    .values({ walletId: a, currencyId: rub, amount: "100" });
  const hold = await billing.transaction.createFinancialRecord({
    data: {
      currencyId: rub,
      kind: "reserve",
      state: "held",
      purpose: "work",
      amount: "40",
    },
    precision: 2,
  });
  await db.insert(Parties).values([
    { transactionId: hold.id, walletId: a, variant: "sender" },
    { transactionId: hold.id, walletId: b, variant: "recipient" },
  ]);
  await expect(billing.wallet.updateCurrencyPolicy(b, [usd])).rejects.toThrow(
    "open obligation",
  );
  await expect(
    billing.transaction.postWalletOperation(transfer(c, a, rub, "1")),
  ).rejects.toThrow("Insufficient");
  await expect(
    billing.transaction.postWalletOperation(transfer(a, b, rub, "0.001")),
  ).rejects.toThrow("precision");
  const results = await Promise.allSettled([
    billing.transaction.postWalletOperation(transfer(a, b, rub, "50")),
    billing.transaction.postWalletOperation(transfer(a, b, rub, "50")),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(await billing.transaction.availableBalance(a, rub)).toEqual({
    total: "50",
    held: "40",
    available: "10",
  });
  expect(await billing.walletsToCurrencies.total(b, rub)).toBe("50");
  const [posted] = results.filter((result) => result.status === "fulfilled");
  if (posted.status !== "fulfilled") {
    throw new Error("Expected a posted wallet operation");
  }
  await billing.transaction.updateReservation({
    id: hold.id,
    data: { state: "settled" },
  });
  const foreignHold = await billing.transaction.createFinancialRecord({
    data: {
      currencyId: usd,
      kind: "reserve",
      state: "settled",
      purpose: "work",
      amount: "10",
    },
    precision: 2,
  });
  await db.insert(Parties).values([
    { transactionId: foreignHold.id, walletId: c, variant: "sender" },
    { transactionId: foreignHold.id, walletId: b, variant: "recipient" },
  ]);
  const [settlement, requestHold] = await db
    .insert(TransactionLinks)
    .values([
      {
        sourceTransactionId: posted.value.id,
        targetTransactionId: hold.id,
        variant: "settlement",
      },
      {
        sourceTransactionId: posted.value.id,
        targetTransactionId: foreignHold.id,
        variant: "request-hold",
      },
    ])
    .returning();
  const scope = await billing.wallet.findByIdStatement({ id: a });
  expect(JSON.stringify(scope)).not.toContain(foreignHold.id);
  expect(scope.operations.map(({ id }) => id).sort()).toEqual(
    [hold.id, posted.value.id].sort(),
  );
  const counterparty = await billing.wallet.findByIdStatement({ id: b });
  expect(counterparty.operations.map(({ id }) => id)).toContain(foreignHold.id);

  const graph = await billing.transaction.findByIdPopulate({
    id: posted.value.id,
  });
  expect(graph?.transactionsToTransactions).toEqual(
    expect.arrayContaining([settlement, requestHold]),
  );
  expect(graph?.transactions).toEqual(
    expect.arrayContaining([
      await billing.transaction.findById({ id: hold.id }),
      await billing.transaction.findById({ id: foreignHold.id }),
    ]),
  );
  const [populated] = await billing.transaction.findPopulate({
    params: {
      filters: {
        and: [{ column: "id", method: "eq", value: posted.value.id }],
      },
    },
  });
  expect(populated).toEqual(graph);
  expect(
    await billing.transaction.findByIdPopulate({ id: randomUUID() }),
  ).toBeNull();
  const firstPage = await billing.transaction.listWalletTransactionsPopulate(
    a,
    { limit: 1 },
  );
  expect(firstPage.items[0].transactionsToTransactions).toContainEqual(
    settlement,
  );
  const nextPage = await billing.transaction.listWalletTransactionsPopulate(a, {
    limit: 1,
    before: firstPage.nextCursor!,
  });
  expect(nextPage.items[0].transactionsToTransactions).toContainEqual(
    settlement,
  );
});

it("requires the full transfer and fee, then posts both exactly once", async () => {
  const rub = await currency(2);
  const a = await wallet([rub]),
    b = await wallet([rub]),
    fee = await wallet([rub]);
  await db
    .insert(Balance)
    .values({ walletId: a, currencyId: rub, amount: "51" });
  const input = transfer(a, b, rub, "50.00");
  input.charges = [
    {
      id: "operator-fee",
      currencyId: rub,
      amount: "2",
      payerWalletId: a,
      recipientWalletId: fee,
    },
  ];
  input.movements.push({
    fromWalletId: a,
    toWalletId: fee,
    currencyId: rub,
    amount: "2.00",
    chargeId: "operator-fee",
  });
  await expect(billing.transaction.postWalletOperation(input)).rejects.toThrow(
    "Insufficient",
  );
  expect(await billing.walletsToCurrencies.total(a, rub)).toBe("51");
  expect(
    (await billing.transaction.listWalletOperations([b])).items,
  ).toHaveLength(0);
  await db
    .insert(Balance)
    .values({ walletId: a, currencyId: rub, amount: "1" });
  const receipt = await billing.transaction.postWalletOperation(input);
  const retry = await billing.transaction.postWalletOperation(input);
  expect(retry.id).toBe(receipt.id);
  const originalDocuments = await documents(receipt.id);
  expect(originalDocuments).toMatchObject([{ invoiceStatus: "paid" }]);
  for (const { id } of await invoiceLinks([receipt.id])) {
    await expect(billing.invoicesToTransactions.delete({ id })).rejects.toThrow(
      "Financial ledger",
    );
    await purgeFixture(billing.invoicesToTransactions.repository, id);
  }
  expect(await documents(receipt.id)).toEqual([]);
  const recovered = await billing.transaction.postWalletOperation(input);
  expect(recovered.id).toBe(receipt.id);
  expect(await documents(receipt.id)).toEqual(originalDocuments);

  // Zero spendable funds do not erase the sender's history.
  await expect(billing.wallet.delete({ id: a })).rejects.toThrow(
    "Existing ledger entries",
  );
  await expect(billing.currency.delete({ id: rub })).rejects.toThrow(
    "Existing ledger entries",
  );
  expect(await billing.walletsToCurrencies.total(a, rub)).toBe("0");
  expect(await billing.walletsToCurrencies.total(b, rub)).toBe("50");
  expect(await billing.walletsToCurrencies.total(fee, rub)).toBe("2");
  await expect(
    billing.transaction.postWalletOperation({
      ...input,
      charges: [{ ...input.charges[0], amount: "3" }],
    }),
  ).rejects.toThrow("Charge differs");
});

it.each([
  [0, "1"],
  [2, "0.01"],
  [8, "0.00000001"],
  [18, "0.000000000000000001"],
] as const)(
  "posts the smallest unit at precision %i and rejects a smaller amount",
  async (digits, unit) => {
    const coin = await currency(digits);
    const a = await wallet([coin]);
    const b = await wallet([coin]);
    await db
      .insert(Balance)
      .values({ walletId: a, currencyId: coin, amount: unit });
    const tooSmall = digits ? unit.replace("1", "01") : "0.1";
    await expect(
      billing.transaction.postWalletOperation(transfer(a, b, coin, tooSmall)),
    ).rejects.toThrow("precision");
    expect(await billing.walletsToCurrencies.total(a, coin)).toBe(unit);
    expect(await billing.walletsToCurrencies.total(b, coin)).toBe("0");
    const receipt = await billing.transaction.postWalletOperation(
      transfer(a, b, coin, unit),
    );
    expect(receipt.walletPosting?.amount).toBe(unit);
    const paid = await documents(receipt.id);
    expect(paid).toMatchObject([
      {
        intentStatus: "succeeded",
        invoiceStatus: "paid",
        currencyId: coin,
        paymentUrl: "",
        provider: "wallet",
      },
    ]);
    expect(
      await billing.paymentIntent.repository.walletAmount(paid[0].intentId),
    ).toBe(await billing.invoice.walletAmount(paid[0].invoiceId));
    expect(
      new Decimal((await billing.invoice.walletAmount(paid[0].invoiceId))!).eq(
        unit,
      ),
    ).toBe(true);
    expect(await billing.walletsToCurrencies.total(b, coin)).toBe(unit);
  },
);

it("rolls back the client debit when the operator cannot fund the counter currency", async () => {
  const rub = await currency(2);
  const usd = await currency(2);
  const client = await wallet([usd]);
  const bank = await wallet([rub]);
  await db.insert(Balance).values([
    { walletId: client, currencyId: usd, amount: "10" },
    { walletId: bank, currencyId: rub, amount: "900" },
  ]);
  await billing.wallet.updateNegativeBalancePolicy(bank, true);
  const input = transfer(client, bank, usd, "10");
  input.operationType = "exchange";
  input.movements.push({
    fromWalletId: bank,
    toWalletId: client,
    currencyId: rub,
    amount: "902.5",
  });
  await expect(billing.transaction.postWalletOperation(input)).rejects.toThrow(
    "Insufficient",
  );
  expect(await billing.walletsToCurrencies.total(client, usd)).toBe("10");
  expect(await billing.walletsToCurrencies.total(bank, rub)).toBe("900");
  expect(await billing.walletsToCurrencies.total(client, rub)).toBe("0");
  expect(await billing.walletsToCurrencies.total(bank, usd)).toBe("0");
  expect(
    (await billing.wallet.findByIdStatement({ id: client })).balances,
  ).toHaveLength(1);
  expect(
    (await billing.wallet.findByIdStatement({ id: bank })).balances,
  ).toHaveLength(1);
  expect(
    (await billing.transaction.listWalletOperations([client])).items,
  ).toHaveLength(0);
});

it("records an exact 18-place credit and its one-unit fee without losing the fractional part of the debit", async () => {
  const coin = await currency(18);
  const a = await wallet([coin]);
  const b = await wallet([coin]);
  const feeWallet = await wallet([coin]);
  const amount = "123456789.000000000000000001";
  const singleUnit = "0.000000000000000001";
  const total = "123456789.000000000000000002";
  await db
    .insert(Balance)
    .values({ walletId: a, currencyId: coin, amount: total });
  const input = transfer(a, b, coin, amount);
  input.charges = [
    {
      id: "fee",
      amount: singleUnit,
      currencyId: coin,
      payerWalletId: a,
      recipientWalletId: feeWallet,
    },
  ];
  input.movements.push({
    chargeId: "fee",
    amount: singleUnit,
    currencyId: coin,
    fromWalletId: a,
    toWalletId: feeWallet,
  });
  const receipt = await billing.transaction.postWalletOperation(input);
  expect(receipt.walletPosting?.totals).toContainEqual({
    walletId: a,
    currencyId: coin,
    debited: total,
    credited: "0",
    net: "-" + total,
  });
  expect(await billing.walletsToCurrencies.total(b, coin)).toBe(amount);
  expect(await billing.walletsToCurrencies.total(feeWallet, coin)).toBe(
    singleUnit,
  );
  expect(await billing.walletsToCurrencies.total(a, coin)).toBe("0");
});

it("reconstructs the accepted movement and charge order in wallet operation receipts", async () => {
  const rub = await currency(2);
  const a = await wallet([rub]);
  const b = await wallet([rub]);
  const feeWallet = await wallet([rub]);
  const processor = await wallet([rub]);
  await db
    .insert(Balance)
    .values({ walletId: a, currencyId: rub, amount: "20" });

  const input = transfer(a, b, rub, "10.00");
  input.movements.unshift({
    fromWalletId: a,
    toWalletId: feeWallet,
    amount: "2.00",
    currencyId: rub,
    chargeId: "wallet-fee",
  });
  input.charges = [
    {
      id: "external-fee",
      amount: "1.00",
      currencyId: rub,
      recipientWalletId: processor,
      providerConfirmation: "paid-outside",
    },
    {
      id: "wallet-fee",
      amount: "2.00",
      currencyId: rub,
      payerWalletId: a,
      recipientWalletId: feeWallet,
    },
    { id: "zero-fee", amount: "0.00", currencyId: rub },
  ];

  const first = await billing.transaction.postWalletOperation(input);
  expect(first.walletPosting?.movements).toEqual([
    { ...input.movements[0], amount: "2" },
    { ...input.movements[1], amount: "10" },
  ]);
  expect(first.walletPosting?.charges).toEqual([
    { ...input.charges[0], amount: "1" },
    { ...input.charges[1], amount: "2" },
    { ...input.charges[2], amount: "0" },
  ]);
  expect(await billing.walletsToCurrencies.total(b, rub)).toBe("10");
  expect(await billing.walletsToCurrencies.total(feeWallet, rub)).toBe("2");
  expect(await billing.walletsToCurrencies.total(a, rub)).toBe("8");
  expect(await billing.walletsToCurrencies.total(processor, rub)).toBe("0");
  expect(
    (await billing.transaction.listWalletOperations([processor])).items,
  ).toEqual([]);
  expect(
    (await billing.transaction.listWalletOperations([feeWallet])).items.map(
      ({ id }) => id,
    ),
  ).toEqual([first.id]);
  const feeDetails = await billing.wallet.findByIdStatement({ id: feeWallet });
  expect(feeDetails.balances).toEqual([
    { currencyId: rub, total: "2", held: "0", available: "2" },
  ]);
  const feeGraph = await billing.wallet.findByIdPopulate({ id: feeWallet });
  expect(feeGraph?.walletsToCurrencies).toMatchObject([
    { walletId: feeWallet, currencyId: rub },
  ]);
  expect(feeDetails.operations).toHaveLength(1);
  const feeOperation = feeDetails.operations[0];
  expect(feeOperation).toMatchObject({
    id: first.id,
    currencyId: null,
    amount: null,
    movements: [
      {
        currencyId: rub,
        amount: "2",
        direction: "credit",
        counterpartyWalletId: a,
      },
    ],
  });
  const [feeMovement] = feeOperation.movements;
  const graph = await billing.transaction.findByIdPopulate({ id: first.id });
  expect(graph?.transactionsToWallets).toEqual(
    expect.arrayContaining(
      await db
        .select()
        .from(Parties)
        .where(eq(Parties.transactionId, feeMovement.transactionId)),
    ),
  );
  expect(graph?.transactionsToCurrencies).toEqual(
    expect.arrayContaining(
      await db
        .select()
        .from(Denomination)
        .where(eq(Denomination.transactionId, feeMovement.transactionId)),
    ),
  );
  expect(graph?.transactionsToTransactions).toEqual(
    expect.arrayContaining(
      await db
        .select()
        .from(TransactionLinks)
        .where(eq(TransactionLinks.sourceTransactionId, first.id)),
    ),
  );
  expect(graph?.currencies).toEqual(
    await db.select().from(Currency).where(eq(Currency.id, rub)),
  );
  expect(graph?.transactions).toContainEqual(
    await billing.transaction.findById({ id: feeMovement.transactionId }),
  );
  expect(feeOperation).not.toHaveProperty("transactionsToWallets");
  expect(feeOperation).not.toHaveProperty("transactionsToCurrencies");
  expect(feeOperation).not.toHaveProperty("transactionsToTransactions");
  expect(JSON.stringify(feeDetails)).not.toContain("paid-outside");
  expect(JSON.stringify(feeDetails)).not.toContain(processor);
  expect(JSON.stringify(feeDetails)).not.toContain(b);

  const payerDetails = await billing.wallet.findByIdStatement({ id: a });
  expect(payerDetails.operations[0]).toMatchObject({
    id: first.id,
    currencyId: rub,
    amount: first.amount,
    movements: [
      {
        transactionId: feeMovement.transactionId,
        currencyId: rub,
        amount: "2",
        direction: "debit",
        counterpartyWalletId: feeWallet,
      },
      {
        transactionId: first.id,
        currencyId: rub,
        amount: "10",
        direction: "debit",
        counterpartyWalletId: b,
      },
    ],
  });
  expect(JSON.stringify(payerDetails)).not.toContain("paid-outside");
  expect(JSON.stringify(payerDetails)).not.toContain(processor);
  expect(
    (await billing.wallet.findByIdStatement({ id: processor })).operations,
  ).toEqual([]);
  expect(await billing.transaction.findByIdReceipt({ id: first.id })).toEqual(
    first,
  );
  await billing.currency.update({ id: rub, data: { minorUnitDigits: 3 } });
  expect(await billing.transaction.postWalletOperation(input)).toEqual(first);
  await expect(
    billing.transaction.postWalletOperation({
      ...input,
      movements: [...input.movements].reverse(),
    }),
  ).rejects.toThrow("different terms");
  await expect(
    billing.transaction.updateReservation({
      id: first.id,
      data: { advanceAmount: "1" },
    }),
  ).rejects.toThrow("Only held Billing reservations");
  await db.insert(Parties).values({
    transactionId: first.id,
    walletId: feeWallet,
    variant: "sender",
  });
  await expect(
    billing.transaction.findByIdReceipt({ id: first.id }),
  ).rejects.toThrow("conflicting sender wallets");
});

it("combines concurrent first credits in one balance and counts a retried transfer once", async () => {
  const rub = await currency(2),
    usd = await currency(2);
  const sender = await wallet([usd]);
  const otherSender = await wallet([usd]);
  const recipient = await wallet([rub]);
  await billing.walletsToCurrencies.applyDelta(sender, usd, "10");
  await billing.walletsToCurrencies.applyDelta(otherSender, usd, "4");
  const input = transfer(sender, recipient, usd, "3");
  const send = () => billing.transaction.postWalletOperation(input);
  const [first, retry] = await Promise.all([
    send(),
    send(),
    billing.transaction.postWalletOperation(
      transfer(otherSender, recipient, usd, "4"),
    ),
  ]);
  expect(first.id).toBe(retry.id);
  const result = await billing.wallet.findByIdPopulate({ id: recipient });
  expect(
    result.walletsToCurrencies.filter((row) => row.currencyId === usd),
  ).toMatchObject([{ amount: expect.stringMatching(/^7(?:[.]0+)?$/) }]);
  expect(await billing.walletsToCurrencies.total(sender, usd)).toBe("7");
  expect(await billing.walletsToCurrencies.total(otherSender, usd)).toBe("0");
});

it("stores the deposit recipient, returns one credit and rejects different replay terms", async () => {
  const rub = await currency(2);
  const a = await wallet([await currency(2)]);
  const b = await wallet([rub]);
  const input = {
    walletId: a,
    currencyId: rub,
    amount: "10.00",
    operationKey: randomUUID(),
    purpose: "provider-deposit",
  };
  const receipt = await billing.transaction.creditExternal(input);
  expect(
    await db
      .select({ variant: Parties.variant })
      .from(Parties)
      .where(eq(Parties.transactionId, receipt.id)),
  ).toEqual([{ variant: "recipient" }]);
  expect(receipt.walletPosting?.movements).toEqual([]);
  expect(receipt.walletPosting?.totals).toEqual([
    { walletId: a, currencyId: rub, debited: "0", credited: "10", net: "10" },
  ]);
  expect(
    (await billing.wallet.findByIdStatement({ id: a })).operations[0].movements,
  ).toMatchObject([
    {
      currencyId: rub,
      amount: "10",
      direction: "credit",
      counterpartyWalletId: null,
    },
  ]);
  expect(
    await billing.transaction.creditExternal({ ...input, amount: "10" }),
  ).toEqual(receipt);
  await expect(
    billing.transaction.creditExternal({ ...input, walletId: b }),
  ).rejects.toThrow("different terms");
});

it("paginates only the selected wallet history and treats foreign and missing cursors identically", async () => {
  const rub = await currency(2);
  const ownWallet = await wallet([rub]);
  const otherWallet = await wallet([rub]);
  const ownDepositIds: string[] = [];
  for (const amount of ["2", "3"]) {
    const deposit = await billing.transaction.creditExternal({
      walletId: ownWallet,
      currencyId: rub,
      amount,
      operationKey: randomUUID(),
      purpose: "test-deposit",
    });
    ownDepositIds.push(deposit.id);
  }
  const foreign = await billing.transaction.creditExternal({
    walletId: otherWallet,
    currencyId: rub,
    amount: "100",
    operationKey: randomUUID(),
    purpose: "test-deposit",
  });
  const first = await billing.transaction.listWalletHistory(ownWallet, {
    limit: 1,
  });
  expect(first.nextCursor).toBe(first.items[0].id);
  const second = await billing.transaction.listWalletHistory(ownWallet, {
    limit: 1,
    before: first.nextCursor!,
  });
  expect(second.nextCursor).toBeNull();
  expect([first.items[0].id, second.items[0].id].sort()).toEqual(
    ownDepositIds.sort(),
  );
  const missing = await billing.wallet.findByIdStatement({
    id: ownWallet,
    before: randomUUID(),
  });
  expect(missing.operations).toEqual([]);
  expect(missing.nextCursor).toBeNull();
  expect(
    await billing.wallet.findByIdStatement({
      id: ownWallet,
      before: foreign.id,
    }),
  ).toEqual(missing);
  expect(missing.balances).toEqual([
    { currencyId: rub, total: "5", held: "0", available: "5" },
  ]);
});

it("records a completed zero-price execution without a wallet movement and skips held and allocated amounts", async () => {
  const coin = await currency(8);
  const charge = await billing.transaction.createFinancialRecord({
    data: {
      kind: "charge",
      state: "posted",
      purpose: "customer-work-payment",
      amount: "0",
      currencyId: coin,
    },
  });
  const held = await billing.transaction.createFinancialRecord({
    data: {
      kind: "reserve",
      state: "held",
      purpose: "work-hold",
      amount: "1",
      currencyId: coin,
    },
  });
  const allocation = await billing.transaction.createFinancialRecord({
    data: {
      kind: "allocation",
      state: "posted",
      purpose: "order-expense",
      amount: "1",
      currencyId: coin,
    },
  });
  expect(await documents(charge.id)).toMatchObject([
    {
      intentStatus: "succeeded",
      invoiceStatus: "paid",
      currencyId: coin,
      provider: "wallet",
      paymentUrl: "",
    },
  ]);
  expect(charge.walletPosting).toBeNull();
  expect(await documents(held.id)).toEqual([]);
  expect(await documents(allocation.id)).toEqual([]);
});

it("reuses the issued wallet invoice and rejects a different amount on redelivery", async () => {
  const coin = await currency(8);
  const sender = await wallet([coin]);
  const recipient = await wallet([coin]);
  await db
    .insert(Balance)
    .values({ walletId: sender, currencyId: coin, amount: "1" });
  await expect(
    withConsistencyTransaction(db, async () => {
      const amount = "0.00002418";
      const intent = await billing.paymentIntent.prepareWalletPayment({
        amount,
        currencyId: coin,
      });
      const [invoice] = await billing.paymentIntentsToInvoices.find({
        params: {
          filters: {
            and: [
              { column: "paymentIntentId", method: "eq", value: intent.id },
            ],
          },
        },
      });
      const posting = {
        ...transfer(sender, recipient, coin, amount),
        operationType: "checkout" as const,
      };
      const checkout = {
        invoiceId: invoice.invoiceId,
        paymentIntentId: intent.id,
        amount,
      };
      const receipt = await billing.transaction.postWalletOperation(
        posting,
        checkout,
      );
      const replay = await billing.transaction.postWalletOperation(
        posting,
        checkout,
      );
      expect(replay.id).toBe(receipt.id);
      expect(
        await billing.invoicesToTransactions.find({
          params: {
            filters: {
              and: [
                { column: "invoiceId", method: "eq", value: invoice.invoiceId },
              ],
            },
          },
        }),
      ).toMatchObject([{ transactionId: receipt.id, variant: "payment" }]);
      await expect(
        billing.transaction.postWalletOperation(posting, {
          ...checkout,
          amount: "0.00002417",
        }),
      ).rejects.toThrow("terms changed");
      throw new Error("rollback issued wallet checkout");
    }),
  ).rejects.toThrow("rollback issued wallet checkout");
  expect(await billing.walletsToCurrencies.total(recipient, coin)).toBe("0");
});

/**
 * BDD Scenario: a bookkeeper records an expense while funds are held.
 * Given a wallet with 100 and an active hold for 20
 * When a permitted debit of 110 posts, the hold is released and the policy is disabled
 * Then the hold survives the debit, the debt survives the policy change and credits repay it.
 */
it("keeps reservations intact and accepts repayments after disabling accounting debt", async () => {
  const usd = await currency(2);
  const other = await currency(2);
  const source = await wallet([usd, other]);
  const recipient = await wallet([usd]);
  await billing.walletsToCurrencies.applyDelta(source, usd, "100");
  await billing.walletsToCurrencies.applyDelta(source, other, "7");
  const hold = await billing.transaction.createFinancialRecord({
    data: {
      currencyId: usd,
      kind: "reserve",
      state: "held",
      purpose: "work",
      amount: "20",
    },
    precision: 2,
  });
  await db.insert(Parties).values([
    { transactionId: hold.id, walletId: source, variant: "sender" },
    { transactionId: hold.id, walletId: recipient, variant: "recipient" },
  ]);
  const balance = () => billing.transaction.availableBalance(source, usd);
  const entry = {
    senderWalletId: source,
    recipientWalletId: recipient,
    currencyId: usd,
    amount: "110",
    operationKey: randomUUID(),
    purpose: "Expense",
  };
  const post = () => billing.transaction.postAccountingTransfer(entry);
  expect(await balance()).toEqual({
    total: "100",
    held: "20",
    available: "80",
  });
  await expect(post()).rejects.toThrow("Insufficient");
  await billing.wallet.updateNegativeBalancePolicy(source, true);
  const ordinary = transfer(source, recipient, usd, "110");
  for (const operationType of [
    "transfer",
    "payout",
    "checkout",
    "refund",
  ] as const) {
    await expect(
      billing.transaction.postWalletOperation({ ...ordinary, operationType }),
    ).rejects.toThrow("Insufficient");
  }
  await expect(
    billing.transaction.postWalletOperation({
      ...ordinary,
      operationType: "accounting",
    }),
  ).rejects.toThrow("Invalid wallet operation");
  const receipt = await post();
  expect(await balance()).toEqual({
    total: "-10",
    held: "20",
    available: "-30",
  });
  await billing.transaction.updateReservation({
    id: hold.id,
    data: { state: "released" },
  });
  await billing.wallet.updateNegativeBalancePolicy(source, false);
  expect(await balance()).toEqual({
    total: "-10",
    held: "0",
    available: "-10",
  });
  expect((await post()).id).toBe(receipt.id);
  await expect(
    billing.transaction.postAccountingTransfer({
      ...entry,
      operationKey: randomUUID(),
    }),
  ).rejects.toThrow("Insufficient");
  const deposit = (amount: string) =>
    billing.transaction.creditExternal({
      walletId: source,
      currencyId: usd,
      amount,
      purpose: "Deposit",
      operationKey: randomUUID(),
    });
  await deposit("3");
  expect((await balance()).total).toBe("-7");
  await deposit("10");
  expect((await balance()).total).toBe("3");
  expect(await billing.walletsToCurrencies.total(source, other)).toBe("7");
  expect(await billing.walletsToCurrencies.total(recipient, usd)).toBe("110");
});

it("serializes concurrent accounting entries and counts each fee and receipt once", async () => {
  const usd = await currency(2);
  const source = await wallet([usd]),
    recipient = await wallet([usd]),
    collector = await wallet([usd]);
  await billing.wallet.updateNegativeBalancePolicy(source, true);
  const entry = {
    senderWalletId: source,
    recipientWalletId: recipient,
    currencyId: usd,
    amount: "4.50",
    purpose: "Adjustment",
    operationKey: randomUUID(),
    fee: { recipientWalletId: collector, amount: "0.01" },
  };
  const post = (terms = entry) =>
    billing.transaction.postAccountingTransfer(terms);
  const [first, retry, second] = await Promise.all([
    post(),
    post(),
    post({ ...entry, operationKey: randomUUID() }),
  ]);
  expect(retry.id).toBe(first.id);
  expect(second.id).not.toBe(first.id);
  expect(await documents(first.id)).toHaveLength(1);
  await expect(
    post({ ...entry, fee: { ...entry.fee, amount: "0.02" } }),
  ).rejects.toThrow("different terms");
  const total = (id: string) => billing.walletsToCurrencies.total(id, usd);
  expect(await Promise.all([source, recipient, collector].map(total))).toEqual([
    "-9.02",
    "9",
    "0.02",
  ]);
  const statement = await billing.wallet.findByIdStatement({ id: source });
  expect(statement.operations).toHaveLength(2);
  expect(statement.operations[0].movements).toHaveLength(2);
});

it("rejects unconnected, imprecise and excessive debits and rolls back a failed credit or invoice", async () => {
  const usd = await currency(2);
  const source = await wallet([usd]),
    recipient = await wallet([usd]);
  await billing.wallet.updateNegativeBalancePolicy(source, true);
  const entry = {
    senderWalletId: source,
    recipientWalletId: recipient,
    currencyId: usd,
    amount: "1",
    purpose: "Expense",
    operationKey: randomUUID(),
  };
  const post = (change: Partial<typeof entry> = {}) =>
    billing.transaction.postAccountingTransfer({ ...entry, ...change });
  await expect(post({ currencyId: await currency(2) })).rejects.toThrow(
    "unconnected",
  );
  await expect(post({ amount: "0.001" })).rejects.toThrow("precision");
  await expect(post({ amount: "-1" })).rejects.toThrow("Invalid accounting");
  await expect(post({ amount: "0" })).rejects.toThrow("positive movement");
  await expect(post({ recipientWalletId: source })).rejects.toThrow(
    "Principal movement",
  );
  const max = "9".repeat(26);
  await billing.walletsToCurrencies.applyDelta(recipient, usd, max);
  await expect(post()).rejects.toThrow("supported range");
  const total = (id: string) => billing.walletsToCurrencies.total(id, usd);
  expect(await total(source)).toBe("0");
  expect(await total(recipient)).toBe(max);
  await billing.walletsToCurrencies.applyDelta(recipient, usd, "-" + max);
  const fail = jest
    .spyOn(billing.paymentIntent, "attachWallet")
    .mockRejectedValueOnce(new Error("Invoice unavailable"));
  try {
    await expect(post()).rejects.toThrow("Invoice unavailable");
  } finally {
    fail.mockRestore();
  }
  expect(await total(source)).toBe("0");
  expect(await total(recipient)).toBe("0");
  expect(
    await billing.transaction.walletOperationByKey(
      source,
      "accounting",
      entry.operationKey,
    ),
  ).toBeFalsy();
  await billing.walletsToCurrencies.applyDelta(source, usd, "-" + max);
  await expect(post()).rejects.toThrow("supported range");
});

/**
 * BDD Scenario: a policy change takes effect before a debit locks the wallet.
 * Given an enabled account with no funds
 * When a concurrent update disables it while the bookkeeper waits for the account
 * Then the debit fails, and ordinary writes cannot turn the policy back on.
 */
it("checks the locked wallet and protects the policy from ordinary writes", async () => {
  const usd = await currency(2);
  const source = await wallet([usd]),
    recipient = await wallet([usd]);
  const data = { allowNegativeBalance: true };
  await expect(billing.wallet.create({ data })).rejects.toThrow(
    "policy action",
  );
  await expect(billing.wallet.update({ id: source, data })).rejects.toThrow(
    "policy action",
  );
  expect(
    (await billing.wallet.findById({ id: source }))?.allowNegativeBalance,
  ).toBe(false);
  await billing.wallet.updateNegativeBalancePolicy(source, true);
  const post = () =>
    billing.transaction.postAccountingTransfer({
      senderWalletId: source,
      recipientWalletId: recipient,
      currencyId: usd,
      amount: "1",
      purpose: "Expense",
      operationKey: randomUUID(),
    });
  const accounts = billing.walletsToCurrencies;
  const lock = accounts.lockAccounts.bind(accounts);
  let arrived!: () => void;
  const waiting = new Promise<void>((resolve) => {
    arrived = resolve;
  });
  const barrier = jest
    .spyOn(accounts, "lockAccounts")
    .mockImplementationOnce((...args) => {
      arrived();
      return lock(...args);
    });
  try {
    let release!: () => void;
    const updated = new Promise<void>((resolve) => {
      release = resolve;
    });
    const disable = withConsistencyTransaction(db, async () => {
      await billing.wallet.updateNegativeBalancePolicy(source, false);
      release();
      await waiting;
    });
    await Promise.race([updated, disable]);
    const result = expect(post()).rejects.toThrow("Insufficient");
    await Promise.all([disable, result]);
  } finally {
    arrived();
    barrier.mockRestore();
  }
  expect(await billing.walletsToCurrencies.total(recipient, usd)).toBe("0");
  await billing.wallet.delete({ id: source });
  await expect(
    billing.wallet.updateNegativeBalancePolicy(source, true),
  ).rejects.toThrow("Wallet not found");
  await expect(post()).rejects.toThrow("Not found. Wallet");
});
