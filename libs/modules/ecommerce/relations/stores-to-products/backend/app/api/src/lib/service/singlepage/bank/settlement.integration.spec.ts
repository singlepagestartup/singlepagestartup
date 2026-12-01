import { eq, inArray } from "drizzle-orm";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Assignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import {
  Table as Offer,
  BankQuote,
  BankVersion,
} from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { randomUUID } from "node:crypto";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  withConsistencyTransaction,
  defaultAppAssembly,
} from "@sps/shared-backend-api";
import { createServices } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { createServices as createBilling } from "@sps/billing/backend/app/api/src/lib/services";
import type { IBankQuoteRequest } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
const commerce = createServices(defaultAppAssembly);
const billing = createBilling(defaultAppAssembly);
const rollback = new Error("Roll back the completed test fixture");
async function isolated(run: () => Promise<void>) {
  try {
    await withConsistencyTransaction(getDrizzle({}), async () => {
      await run();
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) {
      throw error;
    }
  }
}
afterAll(async () => {
  await getPostgresClient().end();
});
async function fixture() {
  const actorId = randomUUID();
  const recipientId = randomUUID();
  const bankOwnerId = randomUUID();
  const store = await commerce.store.create({ data: { slug: randomUUID() } });
  const base = await billing.currency.create({
    data: {
      slug: randomUUID(),
      symbol: "U",
      title: "Test dollar",
      minorUnitDigits: 2,
    },
  });
  const target = await billing.currency.create({
    data: {
      slug: randomUUID(),
      symbol: "R",
      title: "Test ruble",
      minorUnitDigits: 2,
    },
  });
  const client = await billing.wallet.create({
    data: { currencyMode: "multi", allowedCurrencyIds: [base.id, target.id] },
  });
  const recipient = await billing.wallet.create({
    data: { currencyMode: "single", allowedCurrencyIds: [base.id] },
  });
  const bank = await billing.wallet.create({
    data: { currencyMode: "multi", allowedCurrencyIds: [base.id, target.id] },
  });
  const wallets = commerce.storesToBillingModuleWallets;
  for (const [walletId, ownerId] of [
    [client.id, actorId],
    [recipient.id, recipientId],
  ]) {
    await wallets.assign({
      storeId: store.id,
      walletId,
      ownerId,
      role: "servicing",
    });
  }
  for (const currencyId of [base.id, target.id]) {
    await wallets.assign({
      storeId: store.id,
      walletId: bank.id,
      ownerId: bankOwnerId,
      currencyId,
      role: "bank-settlement",
    });
  }
  await billing.walletsToCurrencies.applyDelta(client.id, base.id, "150");
  await billing.walletsToCurrencies.applyDelta(bank.id, target.id, "100000");
  const product = await commerce.product.create({
    data: { kind: "service", type: "one_off", slug: randomUUID() },
  });
  const service = await commerce.storesToProducts.create({
    data: {
      storeId: store.id,
      productId: product.id,
      sku: randomUUID(),
      settings: { standalone: true },
    },
  });
  const published = {
    actorId: bankOwnerId,
    storeId: store.id,
    offerId: service.id,
    fees: [],
    quoteSeconds: 60,
  };
  const request: IBankQuoteRequest = {
    actorId,
    senderId: actorId,
    recipientId,
    senderWalletId: client.id,
    recipientWalletId: recipient.id,
    currencyId: base.id,
    targetCurrencyId: base.id,
    operationType: "transfer",
    mode: "credit",
    quantity: "50",
    purpose: "test transfer",
  };
  return {
    actorId,
    bankOwnerId,
    recipientId,
    store,
    base,
    target,
    client,
    recipient,
    bank,
    wallets,
    published,
    request,
    product,
    service,
  };
}
it("binds a no-fee transfer to the common bank and returns its receipt after reassignment", () =>
  isolated(async () => {
    const f = await fixture();
    const service = commerce.storesToProducts.bank;
    await service.publish({ ...f.published, currencyId: f.base.id });
    const retail = await commerce.storesToProducts.quote({
      offerId: f.published.offerId,
      quantity: 1,
      currencyId: f.base.id,
    });
    expect(retail.amount).toBeNull();
    expect(retail.issues[0]?.code).toBe("bank_quote_required");
    await expect(
      commerce.storesToProducts.purchaseTerms(
        { offerId: f.published.offerId, quantity: 1, currencyId: f.base.id },
        false,
      ),
    ).rejects.toThrow("bank quote");
    const quote = await service.quote(f.request);
    const input = {
      actorId: f.actorId,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const posted = await service.confirm(input);
    expect(posted.orderId).toBeNull();
    expect(posted.receipt.walletPosting?.legs).toHaveLength(1);
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("100");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("50");
    await f.wallets.endAssignment({ id: quote.senderAssignmentId });
    expect((await service.confirm(input)).receipt.id).toBe(posted.receipt.id);
    await expect(service.quote(f.request)).rejects.toThrow("same bank");
  }));
it("lists each bank with an executable publication once and exposes recipient currency codes only after checking service", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    expect(await bank.servicingStoreIds(f.store.id)).toEqual([]);
    const first = await bank.publish({
      ...f.published,
      currencyId: f.target.id,
    });
    const extra = await commerce.storesToProducts.create({
      data: { storeId: f.store.id, productId: f.product.id, sku: randomUUID() },
    });
    const second = await bank.publish({
      ...f.published,
      offerId: extra.id,
      currencyId: f.base.id,
    });
    expect(
      (await bank.servicingStoreIds()).filter((id) => id === f.store.id),
    ).toEqual([f.store.id]);
    const request = {
      ...f.request,
      currencyId: f.target.id,
      targetCurrencyId: f.target.id,
    };
    await expect(
      bank.quote({ ...request, storeId: randomUUID() }),
    ).rejects.toThrow("same bank");
    await expect(bank.quote(request)).rejects.toThrow(
      "Recipient wallet accepts: " + f.base.slug.toUpperCase(),
    );
    const unconfigured = await billing.wallet.create({
      data: { variant: "default" },
    });
    await f.wallets.assign({
      storeId: f.store.id,
      ownerId: f.recipientId,
      walletId: unconfigured.id,
      role: "servicing",
    });
    await expect(
      bank.quote({ ...request, recipientWalletId: unconfigured.id }),
    ).rejects.toThrow("Recipient wallet has no configured currencies");
    const db = commerce.storesToProducts.repository.db;
    await db
      .update(BankVersion)
      .set({ validUntil: new Date(0) })
      .where(eq(BankVersion.id, first.id));
    await db
      .update(BankVersion)
      .set({ endsAt: new Date() })
      .where(eq(BankVersion.id, second.id));
    expect(await bank.servicingStoreIds(f.store.id)).toEqual([]);
  }));
it("retains a published FX price, atomically links the exchange order, and honors its old quote", () =>
  isolated(async () => {
    const f = await fixture();
    const offers = commerce.storesToProducts.bank;
    const pair = await billing.currencyPair.create({
      data: { baseCurrencyId: f.base.id, quoteCurrencyId: f.target.id },
    });
    const first = await offers.publish({
      ...f.published,
      pairId: pair.id,
      bid: "90.25",
      ask: "91",
    });
    const quote = await offers.quote({
      ...f.request,
      recipientId: f.actorId,
      recipientWalletId: f.client.id,
      targetCurrencyId: f.target.id,
      operationType: "exchange",
      mode: "debit",
      quantity: "10",
    });
    await offers.publish({
      ...f.published,
      pairId: pair.id,
      bid: "100",
      ask: "101",
    });
    expect(
      (await offers.history({ storeId: f.store.id, offerId: first.offerId }))
        .length,
    ).toBe(2);
    const input = {
      actorId: f.actorId,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const accepted = await offers.confirm(input);
    expect(accepted.orderId).toEqual(expect.any(String));
    expect(accepted.receipt.walletPosting?.acceptedTerms).toMatchObject({
      versionId: first.id,
      rate: "90.25",
      credit: "902.5",
    });
    expect((await offers.confirm(input)).orderId).toBe(accepted.orderId);
    const history = await commerce.order.walletSettlement.history({
      orderId: accepted.orderId!,
      includeExpenses: false,
    });
    expect(
      history.items.find((row) => row.purpose === "exchange-debit")
        ?.exchangeTerms,
    ).toEqual({
      storeId: f.store.id,
      sku: f.service.sku,
      offerId: f.service.id,
      versionId: first.id,
      rate: "90.25",
      side: "bid",
      sourceCurrencyId: f.base.id,
      targetCurrencyId: f.target.id,
      debit: "10",
      credit: "902.5",
    });
    expect(history.items.map((a) => [a.purpose, a.amount]).sort()).toEqual([
      ["exchange-credit", "902.5"],
      ["exchange-debit", "10"],
    ]);
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.target.id))
        .available,
    ).toBe("902.5");
  }));
async function sale() {
  const f = await fixture();
  const merchant = await commerce.store.create({
    data: { slug: randomUUID() },
  });
  const order = await commerce.order.create({
    data: { type: "cart", status: "new" },
  });
  const product = await commerce.product.create({
    data: { kind: "physical", type: "one_off", slug: randomUUID() },
  });
  const offer = await commerce.storesToProducts.create({
    data: { storeId: merchant.id, productId: product.id, sku: randomUUID() },
  });
  const attr = await commerce.attribute.create({
    data: { number: "100", slug: randomUUID() },
  });
  const key = await commerce.attributeKey.create({
    data: { slug: randomUUID(), type: "price", field: "number" },
  });
  await commerce.attributeKeysToAttributes.create({
    data: { attributeId: attr.id, attributeKeyId: key.id },
  });
  await commerce.storesToProductsToAttributes.create({
    data: { storesToProductsId: offer.id, attributeId: attr.id },
  });
  await commerce.attributesToBillingModuleCurrencies.create({
    data: { attributeId: attr.id, billingModuleCurrencyId: f.base.id },
  });
  await commerce.ordersToProducts.create({
    data: {
      orderId: order.id,
      offerId: offer.id,
      productId: product.id,
      quantity: 1,
    },
  });
  await f.wallets.assign({
    storeId: merchant.id,
    ownerId: f.recipientId,
    walletId: f.recipient.id,
    role: "revenue",
    currencyId: f.base.id,
  });
  return { ...f, order, attr, merchant };
}
it("settles a merchandise sale and partial refund once and preserves the price after a catalog change", () =>
  isolated(async () => {
    const f = await sale();
    const { order, attr } = f;
    const input = {
      actorId: f.actorId,
      payerId: f.actorId,
      payerWalletId: f.client.id,
      orderId: order.id,
      currencyId: f.base.id,
    };
    const service = commerce.order.walletSettlement;
    const preview = await service.preview(input);
    expect(
      await commerce.order.repository.walletCheckout(
        preview.id,
        input.orderId,
        input.actorId,
      ),
    ).toBeUndefined();
    const quote = await service.prepare(input);
    const cmd = { ...input, quoteId: quote.id, operationKey: randomUUID() };
    const posted = await service.pay(cmd);
    expect((await service.pay(cmd)).id).toBe(posted.id);
    await expect(
      service.pay({ ...cmd, operationKey: randomUUID() }),
    ).rejects.toThrow("already");
    await commerce.attribute.update({ id: attr.id, data: { number: "120" } });
    const refund = {
      actorId: f.recipientId,
      storeId: f.merchant.id,
      orderId: order.id,
      transactionId: posted.id,
      amount: "20",
      operationKey: randomUUID(),
    };
    await commerce.storesToOrders.create({
      data: { storeId: f.store.id, orderId: order.id },
    });
    await commerce.storesToOrders.create({
      data: { storeId: f.merchant.id, orderId: order.id },
    });
    await expect(
      service.refund({ ...refund, storeId: f.store.id }),
    ).rejects.toThrow("original selling Store");
    await f.wallets.assign({
      storeId: f.merchant.id,
      ownerId: f.bankOwnerId,
      walletId: f.bank.id,
      role: "revenue",
      currencyId: f.base.id,
    });
    const reversed = await service.refund(refund);
    expect((await service.refund(refund)).id).toBe(reversed.id);
    await expect(
      service.refund({ ...refund, amount: "81", operationKey: randomUUID() }),
    ).rejects.toThrow("exceeds");
    expect(
      (await service.history({ orderId: order.id, includeExpenses: false }))
        .totals[f.base.id],
    ).toMatchObject({ paid: "100", refunded: "20", net: "80" });
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("70");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("80");
  }));

it.each([
  ["sender", true],
  ["sender", false],
  ["recipient", true],
] as const)(
  "reverses the principal and refundable %s service fee (%s)",
  (payer, refundable) =>
    isolated(async () => {
      const f = await sale();
      await commerce.storesToProducts.bank.publish({
        ...f.published,
        currencyId: f.base.id,
        fees: [
          { kind: "fixed", value: "2", basis: "source", payer, refundable },
        ],
      });
      const input = {
        actorId: f.actorId,
        payerId: f.actorId,
        payerWalletId: f.client.id,
        orderId: f.order.id,
        currencyId: f.base.id,
        offerId: f.published.offerId,
      };
      const quote = await commerce.order.walletSettlement.prepare(input);
      expect(quote.debit).toBe(payer === "sender" ? "102" : "100");
      expect(quote.credit).toBe(payer === "recipient" ? "98" : "100");
      const receipt = await commerce.order.walletSettlement.pay({
        ...input,
        quoteId: quote.id,
        operationKey: randomUUID(),
      });
      expect(
        (await billing.transaction.availableBalance(f.bank.id, f.base.id))
          .available,
      ).toBe("2");
      expect(receipt.storeId).toBe(f.store.id);
      expect(receipt.walletPosting?.acceptedTerms.storeId).toBe(f.merchant.id);
      const refund = await commerce.order.walletSettlement.refund({
        actorId: f.recipientId,
        storeId: f.merchant.id,
        orderId: f.order.id,
        transactionId: receipt.id,
        amount: "100",
        operationKey: randomUUID(),
      });
      expect(refund.walletPosting?.charges.length).toBe(refundable ? 1 : 0);
      const history = await commerce.order.walletSettlement.history({
        orderId: f.order.id,
        includeExpenses: true,
        sellerStoreId: f.merchant.id,
      });
      expect(
        history.items.find((row) => row.purpose === "service-fee"),
      ).toMatchObject({
        refundableAmount: refundable ? "2" : "0",
        refundedAmount: refundable ? "2" : "0",
        remainingRefundable: "0",
      });
      expect(
        history.items.find((row) => row.purpose === "refund")
          ?.originalReceiptId,
      ).toBe(receipt.id);
      expect(
        (
          await commerce.order.walletSettlement.history({
            orderId: f.order.id,
            includeExpenses: true,
            sellerStoreId: f.store.id,
          })
        ).items,
      ).toEqual([]);
      expect(
        (await billing.transaction.availableBalance(f.client.id, f.base.id))
          .available,
      ).toBe(payer === "sender" && !refundable ? "148" : "150");
      expect(
        (await billing.transaction.availableBalance(f.bank.id, f.base.id))
          .available,
      ).toBe(refundable ? "0" : "2");
    }),
);
it("rejects direct checkout when servicing changes and leaves the order unpaid", () =>
  isolated(async () => {
    const f = await sale();
    const settlement = commerce.order.walletSettlement;
    const input = {
      actorId: f.actorId,
      payerId: f.actorId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const q = await settlement.prepare(input);
    expect(q.servicing?.storeId).toBe(f.store.id);
    await f.wallets.assign({
      storeId: f.merchant.id,
      walletId: f.client.id,
      ownerId: f.actorId,
      role: "servicing",
    });
    await expect(
      settlement.pay({ ...input, quoteId: q.id, operationKey: randomUUID() }),
    ).rejects.toThrow("bank assignment changed");
    await expect(settlement.prepare(input)).rejects.toThrow("same bank");
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("150");
    expect((await commerce.order.findById({ id: f.order.id }))?.status).toBe(
      "new",
    );
  }));
it("rolls back a debit and order allocation when delivery fails, then accepts the same confirmation", () =>
  isolated(async () => {
    const f = await sale();
    const service = commerce.order.walletSettlement;
    const input = {
      actorId: f.actorId,
      payerId: f.actorId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const q = await service.prepare(input);
    const cmd = { ...input, quoteId: q.id, operationKey: randomUUID() };
    await expect(
      withConsistencyTransaction(commerce.order.repository.db, () =>
        service.pay(cmd, {
          onPaid: async () => {
            throw new Error("test delivery failure");
          },
        }),
      ),
    ).rejects.toThrow("delivery failure");
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("150");
    expect(
      (await service.history({ orderId: f.order.id, includeExpenses: true }))
        .items,
    ).toEqual([]);
    expect((await service.pay(cmd)).state).toBe("posted");
  }));
it("caps payout allocations across orders and validates every allocated currency", () =>
  isolated(async () => {
    const f = await fixture();
    const service = commerce.storesToProducts.bank;
    await service.publish({ ...f.published, currencyId: f.base.id });
    const issuer = await commerce.store.create({
      data: { slug: randomUUID() },
    });
    const payout = {
      ...f.request,
      quantity: "10",
      purpose: "payout",
      payoutStoreId: issuer.id,
    };
    await expect(service.quote(payout)).rejects.toThrow("settlement wallet");
    await f.wallets.assign({
      storeId: issuer.id,
      walletId: f.client.id,
      ownerId: f.actorId,
      currencyId: f.base.id,
      role: "revenue",
    });
    const quote = await service.quote(payout);
    expect(quote.payoutStoreId).toBe(issuer.id);
    const { receipt } = await service.confirm({
      actorId: f.actorId,
      quoteId: quote.id,
      operationKey: randomUUID(),
    });
    const [a, b] = await Promise.all([
      commerce.order.create({ data: {} }),
      commerce.order.create({ data: {} }),
    ]);
    const allocation = commerce.ordersToBillingModuleTransactions;
    const first = {
      orderId: a.id,
      transactionId: receipt.id,
      currencyId: f.base.id,
      amount: "6",
      purpose: "payout" as const,
      allocationKey: "part-a",
    };
    const row = await allocation.allocate(first);
    expect((await allocation.allocate(first)).id).toBe(row.id);
    await allocation.allocate({
      ...first,
      orderId: b.id,
      allocationKey: "part-b",
      amount: "4",
    });
    await expect(
      allocation.allocate({ ...first, allocationKey: "over", amount: "1" }),
    ).rejects.toThrow("exceed");
    await expect(
      allocation.allocate({
        ...first,
        allocationKey: "wrong-currency",
        currencyId: f.target.id,
      }),
    ).rejects.toThrow("currency");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("10");
  }));

it("reads a confirmed external invoice once and refuses a second/internal collection", () =>
  isolated(async () => {
    const f = await sale();
    const service = commerce.order.walletSettlement;
    const input = {
      actorId: f.actorId,
      payerId: f.actorId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const q = await service.prepare(input);
    const intent = await billing.paymentIntent.create({
      data: { amount: 100, status: "succeeded" },
    });
    const invoice = await billing.invoice.create({
      data: { amount: 100, status: "paid", provider: "dummy" },
    });
    await billing.paymentIntentsToInvoices.create({
      data: { paymentIntentId: intent.id, invoiceId: invoice.id },
    });
    await commerce.ordersToBillingModuleCurrencies.create({
      data: {
        orderId: f.order.id,
        billingModuleCurrencyId: f.base.id,
        amount: "100",
      },
    });
    await commerce.ordersToBillingModulePaymentIntents.create({
      data: { orderId: f.order.id, billingModulePaymentIntentId: intent.id },
    });
    await commerce.ordersToBillingModulePaymentIntents.create({
      data: { orderId: f.order.id, billingModulePaymentIntentId: intent.id },
    });
    await expect(
      service.pay({ ...input, quoteId: q.id, operationKey: randomUUID() }),
    ).rejects.toThrow("payment attempt");
    const history = await service.history({
      orderId: f.order.id,
      includeExpenses: true,
    });
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      source: "external",
      transactionId: null,
      invoiceId: invoice.id,
      amount: "100",
    });
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("150");
  }));
it("serializes concurrent confirmations from two database transactions", async () => {
  const db = getDrizzle({});
  const f = await withConsistencyTransaction(db, fixture);
  try {
    const service = commerce.storesToProducts.bank;
    await service.publish({ ...f.published, currencyId: f.base.id });
    const quote = await service.quote(f.request);
    const input = {
      actorId: f.actorId,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const equivalent = await service.quote({ ...f.request, quantity: "50.00" });
    const [a, b] = await Promise.all([
      service.confirm(input),
      service.confirm({ ...input, quoteId: equivalent.id }),
    ]);
    expect(a.receipt.id).toBe(b.receipt.id);
    const changed = await service.quote({ ...f.request, mode: "debit" });
    await expect(
      service.confirm({ ...input, quoteId: changed.id }),
    ).rejects.toThrow("different terms");
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("100");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("50");
  } finally {
    await db.transaction(async (tx) => {
      await tx.delete(BankQuote).where(eq(BankQuote.actorId, f.actorId));
      await tx.delete(Transaction).where(eq(Transaction.actorId, f.actorId));
      await tx.delete(BankVersion).where(eq(BankVersion.storeId, f.store.id));
      await tx.delete(Assignment).where(eq(Assignment.storeId, f.store.id));
      const ids = [f.client.id, f.recipient.id, f.bank.id];
      await tx.delete(Balance).where(inArray(Balance.walletId, ids));
      await tx.delete(Wallet).where(inArray(Wallet.id, ids));
      await tx.delete(Offer).where(eq(Offer.id, f.service.id));
      await tx.delete(Product).where(eq(Product.id, f.product.id));
      await tx.delete(Store).where(eq(Store.id, f.store.id));
      await tx
        .delete(Currency)
        .where(inArray(Currency.id, [f.base.id, f.target.id]));
    });
  }
});
