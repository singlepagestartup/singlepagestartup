import { eq, inArray } from "drizzle-orm";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Assignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { WalletCheckout } from "@sps/ecommerce/models/order/backend/repository/database";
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
    const pair = await billing.currency.ensurePair({
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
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
    const db = commerce.storesToProducts.repository.db;
    const [saved] = await db
      .select()
      .from(BankQuote)
      .where(eq(BankQuote.id, quote.id));
    expect(saved.terms).not.toHaveProperty("versionId");
    // Previously issued quotes included these keys in the JSON document.
    await db
      .update(BankQuote)
      .set({ terms: quote })
      .where(eq(BankQuote.id, quote.id));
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
    expect(
      history.items.map((a) => [a.purpose, a.amount, a.currencyId]).sort(),
    ).toEqual([
      ["exchange-credit", "902.5", f.target.id],
      ["exchange-debit", "10", f.base.id],
    ]);
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.target.id))
        .available,
    ).toBe("902.5");
    await commerce.storesToProducts.update({
      id: f.service.id,
      data: { sku: randomUUID() },
    });
    expect(await offers.forStore(f.store.id, f.service.id)).toEqual([]);
    const versions = await offers.history({
      storeId: f.store.id,
      offerId: f.service.id,
    });
    expect(versions.map((version) => version.sku)).toEqual([
      f.service.sku,
      f.service.sku,
    ]);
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
    const db = commerce.order.repository.db;
    const [saved] = await db
      .select()
      .from(WalletCheckout)
      .where(eq(WalletCheckout.id, quote.id));
    expect(saved.terms).not.toHaveProperty("actorId");
    await db
      .update(WalletCheckout)
      .set({ terms: quote })
      .where(eq(WalletCheckout.id, quote.id));
    const cmd = { ...input, quoteId: quote.id, operationKey: randomUUID() };
    const posted = await service.pay(cmd);
    expect((await service.pay(cmd)).id).toBe(posted.id);
    expect(await service.paidCheckouts([order.id])).toEqual([{ terms: quote }]);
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
      const hold = await billing.transaction.create({
        data: {
          storeId: f.store.id,
          actorId: f.actorId,
          senderId: f.actorId,
          recipientId: f.recipientId,
          currencyId: f.base.id,
          taskId: randomUUID(),
          operationKey: randomUUID(),
          kind: "reserve",
          state: "held",
          purpose: "agent-work",
          amount: "30",
        },
      });
      await billing.transactionsToWallets.create({
        data: {
          transactionId: hold.id,
          senderWalletId: f.client.id,
          recipientWalletId: f.recipient.id,
          currencyId: f.base.id,
        },
      });
      const validUntil = new Date(Date.now() + 30_000).toISOString();
      await commerce.storesToProducts.bank.publish({
        validUntil,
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
      expect(quote.expiresAt).toBe(validUntil);
      const clock = jest
        .spyOn(Date, "now")
        .mockReturnValue(Date.parse(validUntil));
      try {
        await expect(
          commerce.order.walletSettlement.pay({
            ...input,
            quoteId: quote.id,
            operationKey: randomUUID(),
          }),
        ).rejects.toThrow("Checkout expired");
      } finally {
        clock.mockRestore();
      }
      expect(
        await billing.walletsToCurrencies.total(f.client.id, f.base.id),
      ).toBe("150");
      expect(
        (
          await commerce.order.walletSettlement.history({
            orderId: f.order.id,
            includeExpenses: true,
          })
        ).items,
      ).toEqual([]);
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
      expect(
        await billing.transaction.availableBalance(f.client.id, f.base.id),
      ).toEqual({
        total: payer === "sender" ? "48" : "50",
        held: "30",
        available: payer === "sender" ? "18" : "20",
      });
      expect(
        await billing.walletsToCurrencies.total(f.recipient.id, f.base.id),
      ).toBe(quote.credit);
      const refund = await commerce.order.walletSettlement.refund({
        actorId: f.recipientId,
        storeId: f.merchant.id,
        orderId: f.order.id,
        transactionId: receipt.id,
        amount: "100",
        operationKey: randomUUID(),
      });
      expect(refund.walletPosting?.charges.length).toBe(refundable ? 1 : 0);
      expect(refund.walletPosting?.acceptedTerms.retained).toEqual([
        {
          chargeId: receipt.walletPosting?.charges[0].id,
          currencyId: f.base.id,
          amount: refundable ? "0" : "2",
        },
      ]);
      expect(refund.walletPosting?.totals).toContainEqual({
        walletId: f.client.id,
        currencyId: f.base.id,
        debited: "0",
        credited: payer === "sender" && refundable ? "102" : "100",
        net: payer === "sender" && refundable ? "102" : "100",
      });
      const history = await commerce.order.walletSettlement.history({
        orderId: f.order.id,
        includeExpenses: true,
        sellerStoreId: f.merchant.id,
      });
      expect(
        history.items.find((row) => row.purpose === "service-fee"),
      ).toMatchObject({
        feePayer: payer,
        feeRecipientStoreId: f.store.id,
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
        await billing.transaction.availableBalance(f.client.id, f.base.id),
      ).toEqual({
        total: payer === "sender" && !refundable ? "148" : "150",
        held: "30",
        available: payer === "sender" && !refundable ? "118" : "120",
      });
      expect(
        await billing.walletsToCurrencies.total(f.client.id, f.target.id),
      ).toBe("0");
      expect(
        await billing.walletsToCurrencies.total(f.bank.id, f.target.id),
      ).toBe("100000");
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
it("serializes parallel confirmations, publications and servicing periods while preserving the original bank and fee recipient", async () => {
  const db = getDrizzle({});
  const f = await withConsistencyTransaction(db, async () => {
    const initial = await fixture();
    const nextBank = await commerce.store.create({
      data: { slug: randomUUID() },
    });
    const feeWallet = await billing.wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [initial.base.id] },
    });
    const feeOffer = await commerce.storesToProducts.create({
      data: {
        storeId: nextBank.id,
        productId: initial.product.id,
        sku: randomUUID(),
        settings: { standalone: true },
      },
    });
    await initial.wallets.assign({
      role: "commission",
      storeId: nextBank.id,
      walletId: feeWallet.id,
      ownerId: randomUUID(),
      currencyId: initial.base.id,
    });
    await commerce.storesToProducts.bank.publish({
      ...initial.published,
      storeId: nextBank.id,
      offerId: feeOffer.id,
      currencyId: initial.base.id,
    });
    return { ...initial, nextBank, feeWallet, feeOffer };
  });
  try {
    const service = commerce.storesToProducts.bank;
    await service.publish({
      ...f.published,
      currencyId: f.base.id,
      fees: [
        {
          kind: "fixed",
          value: "2",
          payer: "sender",
          basis: "source",
          refundable: true,
          recipientStoreId: f.nextBank.id,
          offerId: f.feeOffer.id,
        },
      ],
    });
    const request = { ...f.request, quantity: "100" };
    const quote = await service.quote(request);
    const input = {
      actorId: f.actorId,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const equivalent = await service.quote({ ...request, quantity: "100.00" });
    const [a, b] = await Promise.all([
      service.confirm(input),
      service.confirm({ ...input, quoteId: equivalent.id }),
    ]);
    expect(a.receipt.id).toBe(b.receipt.id);
    const changed = await service.quote({ ...request, mode: "debit" });
    await expect(
      service.confirm({ ...input, quoteId: changed.id }),
    ).rejects.toThrow("different terms");
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("48");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("100");
    expect(
      await billing.walletsToCurrencies.total(f.feeWallet.id, f.base.id),
    ).toBe("2");
    expect(await billing.walletsToCurrencies.total(f.bank.id, f.base.id)).toBe(
      "0",
    );
    await f.wallets.endAssignment({ id: quote.senderAssignmentId });
    const assign = (storeId: string) =>
      f.wallets.assign({
        storeId,
        walletId: f.client.id,
        role: "servicing",
        ownerId: f.actorId,
      });
    const additions = await Promise.all([
      assign(f.store.id),
      assign(f.nextBank.id),
    ]);
    const periods = await db
      .select()
      .from(Assignment)
      .where(eq(Assignment.walletId, f.client.id));
    const active = periods.filter((p) => p.endsAt === null);
    expect(periods).toHaveLength(3);
    expect(active).toHaveLength(1);
    expect(additions.map((p) => p.id)).toContain(active[0].id);
    const previous = periods.find(
      (p) => p.id !== quote.senderAssignmentId && p.id !== active[0].id,
    )!;
    const original = periods.find((p) => p.id === quote.senderAssignmentId)!;
    expect(original.endsAt!.getTime()).toBeLessThanOrEqual(
      previous.startsAt.getTime(),
    );
    expect(previous.endsAt!.getTime()).toBe(active[0].startsAt.getTime());
    expect(previous.startsAt.getTime()).toBeLessThanOrEqual(
      previous.endsAt!.getTime(),
    );
    expect(periods.every((p) => p.ownerId === f.actorId)).toBe(true);
    await assign(f.nextBank.id);
    expect(
      (
        await f.wallets.current({ walletId: f.client.id, role: "servicing" })
      ).map((p) => p.storeId),
    ).toEqual([f.nextBank.id]);
    const replay = await service.confirm(input);
    expect(replay.receipt.id).toBe(a.receipt.id);
    expect(replay.receipt.walletPosting).toMatchObject({
      storeId: f.store.id,
      acceptedTerms: {
        senderAssignmentId: original.id,
        versionId: quote.versionId,
        debit: "102",
        credit: "100",
      },
      charges: [
        {
          amount: "2",
          recipientStoreId: f.nextBank.id,
          recipientWalletId: f.feeWallet.id,
          offerId: f.feeOffer.id,
        },
      ],
    });
    const publish = (value: string) =>
      service.publish({
        ...f.published,
        currencyId: f.base.id,
        fees: [
          {
            kind: "fixed",
            value,
            payer: "sender",
            basis: "source",
            refundable: true,
          },
        ],
      });
    const revisions = await Promise.all([publish("1"), publish("2")]);
    const history = await service.history({
      storeId: f.store.id,
      offerId: f.service.id,
    });
    const live = history.filter((row) => row.endsAt === null);
    expect(live).toHaveLength(1);
    expect(revisions.map((row) => row.id)).toContain(live[0].id);
    const replaced = history.find(
      (row) =>
        revisions.some((entry) => entry.id === row.id) && row.id !== live[0].id,
    );
    expect(replaced?.endsAt).toEqual(live[0].startsAt);
  } finally {
    await db.transaction(async (tx) => {
      await tx.delete(BankQuote).where(eq(BankQuote.actorId, f.actorId));
      await tx.delete(Transaction).where(eq(Transaction.actorId, f.actorId));
      await tx
        .delete(BankVersion)
        .where(inArray(BankVersion.storeId, [f.store.id, f.nextBank.id]));
      await tx
        .delete(Assignment)
        .where(inArray(Assignment.storeId, [f.store.id, f.nextBank.id]));
      const ids = [f.client.id, f.recipient.id, f.bank.id, f.feeWallet.id];
      await tx.delete(Balance).where(inArray(Balance.walletId, ids));
      await tx.delete(Wallet).where(inArray(Wallet.id, ids));
      await tx
        .delete(Offer)
        .where(inArray(Offer.id, [f.service.id, f.feeOffer.id]));
      await tx.delete(Product).where(eq(Product.id, f.product.id));
      await tx
        .delete(Store)
        .where(inArray(Store.id, [f.store.id, f.nextBank.id]));
      await tx
        .delete(Currency)
        .where(inArray(Currency.id, [f.base.id, f.target.id]));
    });
  }
});

it("preserves the transfer tariff when the bank republishes, including rounded fees and each payer", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    await billing.walletsToCurrencies.applyDelta(
      f.client.id,
      f.base.id,
      "4000",
    );
    const fee = {
      kind: "percentage" as const,
      basis: "source" as const,
      payer: "sender" as const,
      value: "1.5",
      refundable: true,
    };
    const publish = (fees: Parameters<typeof bank.publish>[0]["fees"]) =>
      bank.publish({ ...f.published, currencyId: f.base.id, fees });
    const exactCredit = {
      ...f.request,
      quantity: "1000",
      mode: "credit" as const,
    };
    const first = await publish([fee]);
    const accepted = await bank.quote(exactCredit);
    await publish([{ ...fee, value: "2" }]);
    expect(await bank.quote(exactCredit)).toMatchObject({
      debit: "1020",
      credit: "1000",
      charges: [{ amount: "20" }],
    });
    const input = {
      actorId: f.actorId,
      quoteId: accepted.id,
      operationKey: randomUUID(),
    };
    const sent = await bank.confirm(input);
    expect(sent.receipt.walletPosting?.acceptedTerms).toMatchObject({
      versionId: first.id,
      debit: "1015",
      credit: "1000",
    });
    expect(sent.receipt.walletPosting?.charges).toMatchObject([
      { amount: "15", recipientWalletId: f.bank.id },
    ]);
    expect((await bank.confirm(input)).receipt.id).toBe(sent.receipt.id);
    await publish([{ ...fee, payer: "recipient" }]);
    const receiver = await bank.quote({ ...exactCredit, mode: "debit" });
    expect(receiver).toMatchObject({
      debit: "1000",
      credit: "985",
      charges: [{ amount: "15" }],
    });
    const received = await bank.confirm({
      ...input,
      quoteId: receiver.id,
      operationKey: randomUUID(),
    });
    expect(received.receipt.walletPosting?.totals).toEqual(
      expect.arrayContaining([
        {
          walletId: f.recipient.id,
          currencyId: f.base.id,
          debited: "15",
          credited: "1000",
          net: "985",
        },
      ]),
    );
    await publish([{ ...fee, value: "1" }]);
    expect(
      await bank.quote({ ...exactCredit, quantity: "10.50" }),
    ).toMatchObject({ debit: "10.61", charges: [{ amount: "0.11" }] });
    await expect(publish([{ ...fee, value: "-1" }])).rejects.toThrow(
      "decimal amount",
    );
  }));

it("honors the bank and historical version across reference changes, closed sides and expiry", () =>
  isolated(async () => {
    const f = await fixture();
    const other = await fixture();
    const bank = commerce.storesToProducts.bank;
    const pair = await billing.currency.ensurePair({
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
    });
    const observe = (rate: string, observedAt: Date) =>
      billing.currenciesToCurrencies.create({
        data: {
          pairId: pair.id,
          baseCurrencyId: f.base.id,
          quoteCurrencyId: f.target.id,
          provider: "fixture",
          rate,
          observedAt,
        },
      });
    const firstObs = await observe("94", new Date("2026-03-01T00:00:00Z"));
    const offer = { ...f.published, pairId: pair.id };
    const first = await bank.publish({
      ...offer,
      ask: "90",
      sourceObservationId: firstObs.id,
    });
    const validUntil = new Date(Date.now() + 30_000).toISOString();
    const middle = await bank.publish({
      ...offer,
      ask: "91",
      quoteSeconds: 300,
      validUntil,
    });
    const otherVersion = await bank.publish({
      ...other.published,
      pairId: pair.id,
      ask: "93",
    });
    const buy = {
      ...f.request,
      operationType: "exchange" as const,
      recipientId: f.actorId,
      recipientWalletId: f.client.id,
      currencyId: f.target.id,
      targetCurrencyId: f.base.id,
      quantity: "10",
      mode: "credit" as const,
    };
    await billing.walletsToCurrencies.applyDelta(
      f.client.id,
      f.target.id,
      "5000",
    );
    await billing.walletsToCurrencies.applyDelta(f.bank.id, f.base.id, "100");
    const q = await bank.quote(buy);
    expect(q.expiresAt).toBe(validUntil);
    await observe("95", new Date("2026-03-02T00:00:00Z"));
    expect(await bank.quote(buy)).toMatchObject({
      versionId: middle.id,
      rate: "91",
      debit: "910",
    });
    const last = await bank.publish({ ...offer, ask: "92" });
    expect(await bank.quote(buy)).toMatchObject({
      versionId: last.id,
      rate: "92",
      debit: "920",
    });
    expect(
      await bank.history({
        storeId: f.store.id,
        offerId: f.service.id,
        at: middle.startsAt.toISOString(),
      }),
    ).toMatchObject([{ id: middle.id }]);
    expect(
      await bank.history({
        storeId: f.store.id,
        offerId: f.service.id,
        at: first.startsAt.toISOString(),
      }),
    ).toMatchObject([{ id: first.id }]);
    expect(await bank.forStore(other.store.id)).toMatchObject([
      { id: otherVersion.id, ask: "93" },
    ]);
    for (const wallet of [other.client, other.bank]) {
      await billing.wallet.updateCurrencyPolicy(wallet.id, "multi", [
        ...wallet.allowedCurrencyIds!,
        f.base.id,
        f.target.id,
      ]);
    }
    for (const currencyId of [f.base.id, f.target.id]) {
      await other.wallets.assign({
        storeId: other.store.id,
        role: "bank-settlement",
        walletId: other.bank.id,
        ownerId: other.bankOwnerId,
        currencyId,
      });
    }
    const buyFromOther = {
      ...buy,
      actorId: other.actorId,
      senderId: other.actorId,
      recipientId: other.actorId,
      senderWalletId: other.client.id,
      recipientWalletId: other.client.id,
    };
    expect(await bank.quote(buyFromOther)).toMatchObject({
      versionId: otherVersion.id,
      rate: "93",
      debit: "930",
    });
    const cmd = {
      quoteId: q.id,
      actorId: f.actorId,
      operationKey: randomUUID(),
    };
    const posted = await bank.confirm(cmd);
    expect(posted.receipt.walletPosting?.acceptedTerms).toMatchObject({
      versionId: middle.id,
      debit: "910",
      credit: "10",
    });
    const history = await commerce.order.walletSettlement.history({
      orderId: posted.orderId!,
      includeExpenses: false,
    });
    expect(
      history.items.find((item) => item.exchangeTerms)?.exchangeTerms,
    ).toMatchObject({ versionId: middle.id, debit: "910", credit: "10" });
    await expect(
      bank.quote({ ...buy, storeId: other.store.id }),
    ).rejects.toThrow("same bank");
    const expiring = await bank.quote(buy);
    const db = commerce.storesToProducts.repository.db;
    for (const terms of [q, expiring]) {
      await db
        .update(BankQuote)
        .set({ terms: { ...terms, expiresAt: new Date(0).toISOString() } })
        .where(eq(BankQuote.id, terms.id));
    }
    await expect(
      bank.confirm({
        ...cmd,
        quoteId: expiring.id,
        operationKey: randomUUID(),
      }),
    ).rejects.toThrow("expired");
    expect((await bank.confirm(cmd)).receipt.id).toBe(posted.receipt.id);
    await bank.publish({ ...offer, bid: "90" });
    await expect(bank.quote(buy)).rejects.toThrow("open side");
  }));

it("refunds all wallet movements and order links on a failed FX confirmation with two fee recipients", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    const pair = await billing.currency.ensurePair({
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
    });
    const receiver = await billing.wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [f.target.id] },
    });
    const third = await commerce.store.create({ data: { slug: randomUUID() } });
    await f.wallets.assign({
      storeId: third.id,
      walletId: receiver.id,
      ownerId: f.recipientId,
      role: "commission",
      currencyId: f.target.id,
    });
    const fee = {
      kind: "percentage" as const,
      value: "1",
      basis: "source" as const,
      payer: "sender" as const,
      refundable: true,
      recipientStoreId: third.id,
    };
    const offer = { ...f.published, pairId: pair.id, bid: "90", ask: "91" };
    const first = await bank.publish({ ...offer, fees: [fee] });
    await billing.walletsToCurrencies.applyDelta(
      f.client.id,
      f.target.id,
      "2500",
    );
    await billing.walletsToCurrencies.applyDelta(f.bank.id, f.base.id, "20");
    const buy = {
      ...f.request,
      operationType: "exchange" as const,
      recipientId: f.actorId,
      recipientWalletId: f.client.id,
      currencyId: f.target.id,
      targetCurrencyId: f.base.id,
      mode: "credit" as const,
      quantity: "10",
    };
    const original = await bank.quote(buy);
    expect(original).toMatchObject({
      debit: "919.1",
      credit: "10",
      charges: [{ amount: "9.1", recipientWalletId: receiver.id }],
    });
    await bank.publish({
      ...offer,
      fees: [
        fee,
        { ...fee, recipientStoreId: f.store.id, kind: "fixed", value: "5" },
      ],
    });
    const cmd = {
      actorId: f.actorId,
      quoteId: original.id,
      operationKey: randomUUID(),
    };
    const paid = await bank.confirm(cmd);
    expect(paid.receipt.walletPosting?.acceptedTerms).toMatchObject({
      versionId: first.id,
      debit: "919.1",
      credit: "10",
    });
    const balances = () =>
      Promise.all([
        billing.walletsToCurrencies.total(f.client.id, f.target.id),
        billing.walletsToCurrencies.total(f.client.id, f.base.id),
        billing.walletsToCurrencies.total(f.bank.id, f.target.id),
        billing.walletsToCurrencies.total(f.bank.id, f.base.id),
        billing.walletsToCurrencies.total(receiver.id, f.target.id),
      ]);
    const before = await balances();
    expect(before).toEqual(["1580.9", "160", "100910", "10", "9.1"]);
    const quote = await bank.quote(buy);
    expect(quote.charges.map(({ amount }) => amount)).toEqual(["9.1", "5"]);
    const retry = { ...cmd, quoteId: quote.id, operationKey: randomUUID() };
    const repository = commerce.storesToProducts.repository;
    const failure = jest
      .spyOn(repository, "acceptBankQuote")
      .mockRejectedValueOnce(new Error("receipt link failed"));
    try {
      await expect(
        withConsistencyTransaction(repository.db, () => bank.confirm(retry)),
      ).rejects.toThrow("receipt link failed");
    } finally {
      failure.mockRestore();
    }
    expect(await balances()).toEqual(before);
    expect(
      await billing.transaction.walletOperationByKey(
        f.actorId,
        "exchange",
        retry.operationKey,
      ),
    ).toBeUndefined();
    const storeOrders = () =>
      commerce.storesToOrders.find({
        params: {
          filters: {
            and: [{ column: "storeId", method: "eq", value: f.store.id }],
          },
        },
      });
    expect((await storeOrders()).map((link) => link.orderId)).toEqual([
      paid.orderId,
    ]);
    const second = await bank.confirm(retry);
    expect(second.orderId).not.toBe(paid.orderId);
    expect(await balances()).toEqual(["656.8", "170", "101825", "0", "18.2"]);
    const unavailable = await bank.quote({ ...buy, quantity: "1" });
    await expect(
      withConsistencyTransaction(repository.db, () =>
        bank.confirm({
          ...cmd,
          quoteId: unavailable.id,
          operationKey: randomUUID(),
        }),
      ),
    ).rejects.toThrow("Insufficient");
    expect(await storeOrders()).toHaveLength(2);
  }));

it("settles the net amount of a sale against a fixed target fee and leaves no order for an unreachable quantity", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    const pair = await billing.currency.ensurePair({
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
    });
    const offer = { ...f.published, pairId: pair.id, bid: "90", ask: "91.25" };
    const sell = {
      ...f.request,
      operationType: "exchange" as const,
      recipientId: f.actorId,
      recipientWalletId: f.client.id,
      targetCurrencyId: f.target.id,
    };
    await bank.publish({ ...offer, fees: [] });
    const inverse = await bank.quote({
      ...sell,
      currencyId: f.target.id,
      targetCurrencyId: f.base.id,
      mode: "debit",
      quantity: "912.50",
    });
    expect(inverse).toMatchObject({ debit: "912.5", credit: "10" });
    const fee = {
      basis: "target" as const,
      payer: "recipient" as const,
      kind: "fixed" as const,
      value: "5",
      refundable: false,
    };
    await bank.publish({ ...offer, fees: [fee] });
    for (const [mode, quantity] of [
      ["debit", "10"],
      ["credit", "895"],
    ] as const) {
      const quote = await bank.quote({ ...sell, mode, quantity });
      expect(quote).toMatchObject({
        sourceAmount: "10",
        targetAmount: "900",
        debit: "10",
        credit: "895",
        charges: [{ amount: "5", recipientWalletId: f.bank.id }],
      });
      if (mode === "credit") {
        const paid = await bank.confirm({
          actorId: f.actorId,
          quoteId: quote.id,
          operationKey: randomUUID(),
        });
        expect(paid.receipt.walletPosting?.charges[0]).toMatchObject({
          amount: "5",
          recipientWalletId: f.bank.id,
        });
      }
    }
    await expect(
      bank.quote({ ...sell, mode: "debit", quantity: "0.01" }),
    ).rejects.toThrow("cannot be settled");
    await billing.currency.update({
      id: f.base.id,
      data: { minorUnitDigits: 0 },
    });
    await billing.currency.update({
      id: f.target.id,
      data: { minorUnitDigits: 0 },
    });
    await bank.publish({ ...offer, bid: "2", fees: [] });
    await expect(
      bank.quote({ ...sell, mode: "credit", quantity: "3" }),
    ).rejects.toThrow("cannot be settled");
    const rows = await commerce.storesToOrders.find({
      params: {
        filters: {
          and: [{ column: "storeId", method: "eq", value: f.store.id }],
        },
      },
    });
    expect(rows).toHaveLength(1);
  }));
