import { randomUUID } from "node:crypto";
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
import { createServices } from "@sps/billing/backend/app/api/src/lib/services";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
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
  await billing.wallet.updateCurrencyPolicy(
    row.id,
    currencyIds.length === 1 ? "single" : "multi",
    currencyIds,
  );
  return row.id;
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
  await db
    .delete(Transaction)
    .where(
      inArray(
        Transaction.id,
        db
          .select({ id: Parties.transactionId })
          .from(Parties)
          .where(inArray(Parties.senderWalletId, createdWallets)),
      ),
    );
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

it("posts all FX and fee movements once, at 18 places and under the caller's transaction", async () => {
  const rub = await currency(2),
    token = await currency(18);
  const a = await wallet([rub, token]),
    bank = await wallet([rub, token]),
    fee = await wallet([token]);
  const tiny = "0.000000000000000001";
  await db.insert(Balance).values([
    { walletId: a, currencyId: rub, amount: "100" },
    { walletId: bank, currencyId: token, amount: "1.000000000000000001" },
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
  );
  input.charges.push({
    id: "trade-fee",
    currencyId: token,
    amount: tiny,
    payerWalletId: a,
    recipientWalletId: fee,
  });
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
    (await billing.transaction.listWalletOperations([fee])).items.map(
      (i) => i.id,
    ),
  ).toEqual([first.id]);
  await expect(
    billing.transaction.postWalletOperation({
      ...input,
      purpose: "different-purpose",
    }),
  ).rejects.toThrow("different terms");
  await expect(
    billing.wallet.updateCurrencyPolicy(a, "single", [rub]),
  ).rejects.toThrow("open obligation");
  await expect(
    billing.currency.update({ id: token, data: { minorUnitDigits: 12 } }),
  ).rejects.toMatchObject({
    cause: { code: "23514", message: expect.stringContaining("precision") },
  });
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
  const [hold] = await db
    .insert(Transaction)
    .values({
      currencyId: rub,
      kind: "reserve",
      state: "held",
      purpose: "work",
      amount: "40",
    })
    .returning();
  await db.insert(Parties).values({
    transactionId: hold.id,
    senderWalletId: a,
    recipientWalletId: b,
    currencyId: rub,
  });
  await expect(
    billing.wallet.updateCurrencyPolicy(b, "single", [usd]),
  ).rejects.toThrow("open obligation");
  await expect(
    billing.transaction.postWalletOperation(transfer(a, c, rub, "1")),
  ).rejects.toThrow("support this currency");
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
    expect(await billing.walletsToCurrencies.total(b, coin)).toBe(unit);
  },
);

it("rolls back the client debit when the operator cannot fund the counter currency", async () => {
  const rub = await currency(2);
  const usd = await currency(2);
  const client = await wallet([usd, rub]);
  const bank = await wallet([usd, rub]);
  await db.insert(Balance).values([
    { walletId: client, currencyId: usd, amount: "10" },
    { walletId: bank, currencyId: rub, amount: "900" },
  ]);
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
