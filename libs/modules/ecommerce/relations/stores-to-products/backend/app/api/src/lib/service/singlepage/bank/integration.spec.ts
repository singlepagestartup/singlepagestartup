/**
 * BDD Suite: settlement of purchases, transfers and currency exchanges.
 * Given: a buyer has a quote and a funded wallet.
 * When: the buyer prepares, confirms or retries a payment.
 * Then: the accepted terms govern the receipt and failed attempts leave balances intact.
 */
import { purgePrivateFileFixture } from "../../../../../../../../../../../../../tools/testing/purge-fixture";
import { Table as Denominations } from "@sps/billing/relations/transactions-to-currencies/backend/repository/database";
import { Table as TransactionLinks } from "@sps/billing/relations/transactions-to-transactions/backend/repository/database";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as Balance } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import { Table as OrderPayment } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as CheckoutWallet } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets/backend/repository/database";
import { Table as OrderTransaction } from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Assignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as AssignmentCurrency } from "@sps/ecommerce/relations/stores-to-billing-module-wallets-to-billing-module-currencies/backend/repository/database";
import { Table as Product } from "@sps/ecommerce/models/product/backend/repository/database";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as PriceCurrency } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { upgradeDepositProducts } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database/src/lib/upgrade-deposit-products";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { randomUUID } from "node:crypto";
import { removeFixtureWalletPayments } from "../../../../../../../../../../../../../tools/testing/wallet-payment-fixture";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  consistencyContext,
  withConsistencyTransaction,
  configureRecordAccess,
  createAppAssembly,
} from "@sps/shared-backend-api";
import { createServices } from "@sps/ecommerce/backend/app/api/src/lib/services";
import { createServices as createBilling } from "@sps/billing/backend/app/api/src/lib/services";
import type { IBankQuoteRequest } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
const assembly = createAppAssembly();
configureRecordAccess(
  {
    visibility: async () => () => undefined,
  },
  assembly,
);
const commerce = createServices(assembly);
const billing = createBilling(assembly);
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
async function expectReadOnlyQuote(id: string, variant: string, type: string) {
  await expect(
    commerce.order.update({
      id,
      data: {
        variant: "default",
        type: "cart",
        status: "canceled",
        comment: "changed",
      },
    }),
  ).rejects.toThrow("No editable Order");
  await expect(commerce.order.delete({ id })).rejects.toThrow(
    "No editable Order",
  );
  const version = { id, deletedAt: new Date().toISOString() };
  await expect(commerce.order.restore(version)).rejects.toThrow(
    "Conflict error",
  );
  await expect(
    commerce.order.destroy({ ...version, confirm: true }),
  ).rejects.toThrow("Conflict error");
  expect(await commerce.order.findById({ id })).toMatchObject({
    id,
    variant,
    type,
  });
}
async function fixture() {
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
  const client = await billing.wallet.createWithCurrencies([
    base.id,
    target.id,
  ]);
  const recipient = await billing.wallet.createWithCurrencies([base.id]);
  const bank = await billing.wallet.createWithCurrencies([base.id, target.id]);
  const wallets = commerce.storesToBillingModuleWallets;
  for (const walletId of [client.id, recipient.id]) {
    await wallets.assign({
      storeId: store.id,
      walletId,
      role: "servicing",
    });
  }
  for (const currencyId of [base.id, target.id]) {
    await wallets.assign({
      storeId: store.id,
      walletId: bank.id,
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
    storeId: store.id,
    offerId: service.id,
    fees: [],
    quoteSeconds: 60,
  };
  const request: IBankQuoteRequest = {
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
it("accepts a transfer to the sender bank's own wallet only for its active settlement currency", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    await bank.publish({ ...f.published, currencyId: f.base.id });
    const request = { ...f.request, recipientWalletId: f.bank.id };
    const destination = { walletId: f.client.id, recipientWalletId: f.bank.id };
    const balance = async (walletId: string) =>
      (await billing.transaction.availableBalance(walletId, f.base.id))
        .available;
    const assignments = await f.wallets.current({
      storeId: f.store.id,
      walletId: f.bank.id,
      currencyId: f.base.id,
      role: "bank-settlement",
    });
    expect(await bank.available(destination)).toMatchObject([
      { offerId: f.service.id },
    ]);
    await expect(
      bank.quote({ ...request, recipientWalletId: f.client.id.toUpperCase() }),
    ).rejects.toThrow("distinct wallets");
    const pending = await bank.quote(request);
    const input = {
      senderWalletId: f.client.id,
      operationKey: randomUUID(),
      quoteId: pending.id,
    };
    await f.wallets.endAssignment({ id: assignments[0].id });
    expect(await bank.available(destination)).toEqual([]);
    await expect(bank.quote(request)).rejects.toThrow("same bank");
    await expect(bank.confirm(input)).rejects.toThrow("assignment changed");
    expect(await balance(f.client.id)).toBe("150");
    expect(await balance(f.bank.id)).toBe("0");
    const other = await commerce.store.create({ data: { slug: randomUUID() } });
    await f.wallets.assign({
      storeId: other.id,
      walletId: f.bank.id,
      currencyId: f.base.id,
      role: "bank-settlement",
    });
    await expect(bank.quote(request)).rejects.toThrow("same bank");
    await f.wallets.assign({
      storeId: f.store.id,
      walletId: f.bank.id,
      currencyId: f.base.id,
      role: "bank-settlement",
    });
    const beforeSwitch = await bank.quote(request);
    const foreignService = await f.wallets.assign({
      storeId: other.id,
      walletId: f.bank.id,
      role: "servicing",
    });
    expect(await bank.available(destination)).toEqual([]);
    await expect(
      bank.confirm({ ...input, quoteId: beforeSwitch.id }),
    ).rejects.toThrow("assignment changed");
    expect(await balance(f.client.id)).toBe("150");
    await f.wallets.endAssignment({ id: foreignService.id });
    const accepted = await bank.quote(request);
    const confirmation = { ...input, quoteId: accepted.id };
    const posted = await bank.confirm(confirmation);
    expect((await bank.confirm(confirmation)).receipt.id).toBe(
      posted.receipt.id,
    );
    expect(await balance(f.client.id)).toBe("100");
    expect(await balance(f.bank.id)).toBe("50");
    expect(
      await f.wallets.current({ walletId: f.bank.id, role: "servicing" }),
    ).toEqual([]);
  }));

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
      senderWalletId: f.client.id,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const posted = await service.confirm(input);
    expect(posted.orderId).toBeNull();
    expect(posted.receipt.walletPosting?.movements).toHaveLength(1);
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
    const relations = commerce.ordersToBillingModuleTransactions;
    const forQuote = {
      params: {
        filters: {
          and: [{ column: "orderId", method: "eq" as const, value: quote.id }],
        },
      },
    };
    const links = await relations.find(forQuote);
    expect(links).toEqual([
      expect.objectContaining({
        variant: "bank-quote-confirmation",
        transactionId: posted.receipt.id,
      }),
    ]);

    const projectRelation = {
      orderId: quote.id,
      transactionId: posted.receipt.id,
      variant: "project-reference",
    };
    const first = await relations.create({ data: projectRelation });
    const second = await relations.create({ data: projectRelation });
    expect(second.id).not.toBe(first.id);
    await relations.create({
      data: { ...projectRelation, variant: "work-funding" },
    });
    expect(await relations.findAllocations({ orderId: quote.id })).toEqual([]);
    expect((await service.confirm(input)).receipt.id).toBe(posted.receipt.id);

    await expect(service.quote(f.request)).rejects.toThrow("same bank");
  }));
it("retains the seller and SKU when upgrading deposits", () =>
  isolated(async () => {
    const f = await fixture();
    const tx = consistencyContext.getStore()!.database!;
    const [product] = await tx
      .insert(Product)
      .values({ slug: randomUUID(), kind: "digital" })
      .returning();
    const settings = { walletDeposit: true, standalone: true };
    const [offer] = await tx
      .insert(Offer)
      .values({
        sku: randomUUID(),
        productId: product.id,
        storeId: f.store.id,
        settings,
      })
      .returning();
    await upgradeDepositProducts(tx);
    await upgradeDepositProducts(tx);
    expect(await commerce.product.findById({ id: product.id })).toMatchObject({
      kind: "deposit",
    });
    const upgraded = await commerce.storesToProducts.findById({ id: offer.id });
    expect(upgraded).toMatchObject({
      productId: product.id,
      storeId: f.store.id,
      sku: offer.sku,
    });
    expect(upgraded?.settings).toEqual({ standalone: true });
  }));
it("opens the receiving balance only on confirmation at the same bank", () =>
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
    await billing.walletsToCurrencies.applyDelta(
      f.client.id,
      f.target.id,
      "100",
    );
    expect(
      await bank.available({
        walletId: f.client.id,
        recipientWalletId: f.recipient.id,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ baseCurrencyId: f.target.id }),
      ]),
    );
    const quote = await bank.quote(request);
    const balances = async (id: string) =>
      (await billing.wallet.findByIdStatement({ id })).balances;
    expect(await balances(f.recipient.id)).toHaveLength(1);
    await bank.confirm({
      senderWalletId: f.client.id,
      quoteId: quote.id,
      operationKey: randomUUID(),
    });
    expect(await balances(f.recipient.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ currencyId: f.target.id, available: "50" }),
      ]),
    );
    const unconfigured = await billing.wallet.create({
      data: { variant: "default" },
    });
    await f.wallets.assign({
      storeId: f.store.id,
      walletId: unconfigured.id,
      role: "servicing",
    });
    const unused = await bank.quote({
      ...request,
      recipientWalletId: unconfigured.id,
    });
    expect(unused.targetCurrencyId).toBe(f.target.id);
    expect(await balances(unconfigured.id)).toHaveLength(0);
    // Publishing a closed exchange supersedes both transfer offers.
    for (const offer of [first, second]) {
      await bank.publish({
        ...f.published,
        offerId: offer.offerId,
        baseCurrencyId: f.base.id,
        quoteCurrencyId: f.target.id,
      });
    }
    expect(await bank.servicingStoreIds(f.store.id)).toEqual([]);
  }));
it("offers only funded exchange directions and restores them when the bank receives currency", () =>
  isolated(async () => {
    const f = await fixture();
    const bank = commerce.storesToProducts.bank;
    await bank.publish({
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      bid: "90",
      ask: "100",
    });
    const read = () => bank.available({ walletId: f.client.id });
    expect(await read()).toMatchObject([{ bid: "90", ask: null }]);
    await billing.walletsToCurrencies.applyDelta(
      f.bank.id,
      f.target.id,
      "-100000",
    );
    expect(await read()).toEqual([]);
    expect(
      await bank.available({ walletId: f.client.id, includeSuspended: true }),
    ).toMatchObject([
      { bid: null, ask: null, suspended: { bid: "90", ask: "100" } },
    ]);
    expect(await bank.forStore(f.store.id)).toMatchObject([
      { bid: "90", ask: "100" },
    ]);
    await billing.walletsToCurrencies.applyDelta(f.bank.id, f.base.id, "5");
    expect(await read()).toMatchObject([{ bid: null, ask: "100" }]);
    await bank.publish({ ...f.published, currencyId: f.target.id });
    expect(await read()).toMatchObject([
      { baseCurrencyId: f.target.id, quoteCurrencyId: f.target.id },
    ]);
  }));

it("retains a published FX price, atomically links the exchange order, and honors its old quote", () =>
  isolated(async () => {
    const f = await fixture();
    await billing.wallet.updateCurrencyPolicy(f.client.id, [f.base.id]);
    const offers = commerce.storesToProducts.bank;
    const first = await offers.publish({
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      bid: "90.25",
      ask: "91",
    });
    expect(await offers.available({ walletId: f.client.id })).toMatchObject([
      { bid: "90.25", ask: null },
    ]);
    const quote = await offers.quote({
      ...f.request,
      recipientWalletId: f.client.id,
      targetCurrencyId: f.target.id,
      operationType: "exchange",
      mode: "debit",
      quantity: "10",
    });
    expect(
      (await billing.wallet.findByIdStatement({ id: f.client.id })).balances,
    ).toHaveLength(1);
    await offers.publish({
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      bid: "100",
      ask: "101",
    });
    expect(
      (await offers.history({ storeId: f.store.id, offerId: first.offerId }))
        .length,
    ).toBe(2);
    const input = {
      senderWalletId: f.client.id,
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    const attribute = await commerce.attribute.findById({ id: first.id });
    expect(attribute).toMatchObject({
      variant: "bank-price",
      bankPrice: { bid: "90.25", ask: "91" },
    });
    await expect(
      commerce.attribute.update({ id: first.id, data: { bankPrice: null } }),
    ).rejects.toThrow("Publish a new bank price");
    const values = await commerce.attributesToBillingModuleCurrencies.find({
      params: {
        filters: {
          and: [{ column: "attributeId", method: "eq", value: first.id }],
        },
      },
    });
    expect(
      values.map((row) => [row.variant, row.billingModuleCurrencyId]).sort(),
    ).toEqual([
      ["bank-base-currency", f.base.id],
      ["bank-quote-currency", f.target.id],
    ]);
    await expect(commerce.attribute.delete({ id: first.id })).rejects.toThrow(
      "Publish a new bank price",
    );
    for (const { id } of values) {
      await expect(
        commerce.attributesToBillingModuleCurrencies.delete({ id }),
      ).rejects.toThrow("immutable");
    }
    await expect(
      commerce.storesToProducts.delete({ id: first.offerId }),
    ).rejects.toThrow("price history");
    const safeOrder = await commerce.order.findById({ id: quote.id });
    expect(safeOrder).not.toHaveProperty("bankQuote");
    await expect(
      commerce.order.count({
        params: {
          filters: {
            and: [{ column: "bankQuote", method: "isNotNull", value: null }],
          },
        },
      }),
    ).rejects.toThrow("Unknown public Order column");
    await expect(
      offers.confirm({ ...input, senderWalletId: f.recipient.id }),
    ).rejects.toThrow("Quote not found");
    await expectReadOnlyQuote(quote.id, "bank-quote", "quote");
    const accepted = await offers.confirm(input);
    await expectReadOnlyQuote(quote.id, "currency-exchange", "history");
    expect(accepted.orderId).toEqual(expect.any(String));
    expect(accepted.receipt.walletPosting).not.toHaveProperty("acceptedTerms");
    expect(accepted.receipt.walletPosting).not.toHaveProperty("storeId");
    expect(accepted.quote).toMatchObject({
      versionId: first.id,
      rate: "90.25",
      credit: "902.5",
    });
    expect((await offers.confirm(input)).receipt.id).toBe(accepted.receipt.id);
    const exchangeLinks = await commerce.ordersToBillingModuleTransactions.find(
      {
        params: {
          filters: {
            and: [
              {
                column: "transactionId",
                method: "eq",
                value: accepted.receipt.id,
              },
            ],
          },
        },
      },
    );
    expect(
      exchangeLinks.map((link) => [link.orderId, link.variant]).sort(),
    ).toEqual([[quote.id, "bank-quote-confirmation"]]);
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
    const storedCurrency = await commerce.ordersToBillingModuleCurrencies.find({
      params: {
        filters: {
          and: [{ column: "orderId", method: "eq", value: quote.id }],
        },
      },
    });
    expect(storedCurrency).toEqual([
      expect.objectContaining({
        billingModuleCurrencyId: f.base.id,
        amount: null,
      }),
    ]);
    expect(
      await commerce.order.walletSettlement.savedPayment(quote.id),
    ).toEqual({ amount: "10", currencyId: f.base.id });
    const shown = await commerce.order.findByIdExtended({ id: quote.id });
    expect(shown.checkoutAttributesByCurrency).toMatchObject({
      exactAmount: "10",
    });
    expect(shown.ordersToBillingModuleCurrencies[0]).toMatchObject({
      billingModuleCurrencyId: f.base.id,
      amount: "10",
    });
    const allocations = commerce.ordersToBillingModuleTransactions;
    const expectedAmounts = [
      {
        orderId: quote.id,
        transactionId: accepted.receipt.id,
        variant: "exchange-debit",
        currencyId: f.base.id,
        amount: "10",
      },
      {
        orderId: quote.id,
        transactionId: accepted.receipt.id,
        variant: "exchange-credit",
        currencyId: f.target.id,
        amount: "902.5",
      },
    ].map((amount) => expect.objectContaining(amount));
    expect(await allocations.findAllocations({ orderId: quote.id })).toEqual(
      expectedAmounts,
    );
    await consistencyContext
      .getStore()!
      .database!.update(Order)
      .set({ type: "quote", variant: "bank-quote" })
      .where(eq(Order.id, quote.id));
    expect(
      await allocations.findAllocations({ receiptIds: [accepted.receipt.id] }),
    ).toEqual(expectedAmounts);
    const otherStore = await commerce.store.create({
      data: { slug: randomUUID() },
    });
    await expect(
      commerce.storesToProducts.update({
        id: f.service.id,
        data: { storeId: otherStore.id },
      }),
    ).rejects.toThrow("issuing Store");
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

interface ISaleOptions {
  interval?: string;
  fixedResultPrice?: string;
}

async function sale({ interval, fixedResultPrice }: ISaleOptions = {}) {
  const f = await fixture();
  const merchant = await commerce.store.create({
    data: { slug: randomUUID() },
  });
  const order = await commerce.order.create({
    data: { type: "cart", status: "new" },
  });
  const product = await commerce.product.create({
    data: {
      kind: fixedResultPrice ? "service" : "physical",
      type: interval ? "subscription" : "one_off",
      slug: randomUUID(),
    },
  });
  const offer = await commerce.storesToProducts.create({
    data: {
      storeId: merchant.id,
      productId: product.id,
      sku: randomUUID(),
      ...(fixedResultPrice && {
        settings: {
          standalone: true,
          workPaymentMode: "fixed-result" as const,
        },
      }),
    },
  });
  const attr = await commerce.attribute.create({
    data: { number: fixedResultPrice ?? "100", slug: randomUUID() },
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
  let intervalAttributeId: string | undefined;
  if (interval) {
    const intervalKey = await commerce.attributeKey.create({
      data: { slug: randomUUID(), type: "interval", field: "string" },
    });
    const intervalAttribute = await commerce.attribute.create({
      data: { slug: randomUUID(), string: { en: interval } },
    });
    intervalAttributeId = intervalAttribute.id;
    await commerce.attributeKeysToAttributes.create({
      data: {
        attributeId: intervalAttribute.id,
        attributeKeyId: intervalKey.id,
      },
    });
    await commerce.productsToAttributes.create({
      data: { productId: product.id, attributeId: intervalAttribute.id },
    });
  }
  await commerce.ordersToProducts.createSelection({
    data: {
      orderId: order.id,
      offerId: offer.id,
      productId: product.id,
      quantity: 1,
    },
  });
  await f.wallets.assign({
    storeId: merchant.id,
    walletId: f.recipient.id,
    role: "revenue",
    currencyId: f.base.id,
  });
  return {
    ...f,
    order,
    offer,
    attr,
    intervalAttributeId,
    merchant,
    customerId: randomUUID(),
  };
}
it("releases the selected cart line when a wallet payment is canceled", () =>
  isolated(async () => {
    const f = await sale();
    const settlement = commerce.order.walletSettlement;
    const quote = await settlement.prepare({
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    });
    await settlement.cancelPrepared(f.order.id);
    await settlement.cancelPrepared(f.order.id);
    expect(
      await billing.paymentIntent.findById({ id: quote.id }),
    ).toMatchObject({ status: "canceled" });
    const lineId = quote.lines[0].lineId!;
    const hidden = await commerce.ordersToProducts.delete({ id: lineId });
    expect(hidden.deletedAt).toBeInstanceOf(Date);
    expect(
      await commerce.ordersToProducts.findByIdSelection({ id: lineId }),
    ).toBeFalsy();
    await commerce.ordersToProducts.restore({
      id: lineId,
      deletedAt: hidden.deletedAt!.toISOString(),
    });
    expect(
      await commerce.ordersToProducts.findByIdSelection({ id: lineId }),
    ).toMatchObject({
      offerId: f.offer.id,
      orderId: f.order.id,
    });
    expect(
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [f.order.id],
      }),
    ).toEqual([]);
  }));

it("charges once for a revised file and preserves consent when its publication is retried", () =>
  isolated(async () => {
    const price = "5";
    const f = await sale({ fixedResultPrice: price });
    const employeeId = randomUUID();
    const { work, walletSettlement } = commerce.order;
    const scope = {
      orderId: f.order.id,
      customerId: f.customerId,
      storeId: f.merchant.id,
      taskId: randomUUID(),
    };
    await work.register({
      ...scope,
      offerId: f.offer.id,
      kind: "individual-service",
    });
    await work.startServiceDiscussion(scope);
    const input = {
      orderId: f.order.id,
      customerId: f.customerId,
      payerWalletId: f.client.id,
      currencyId: f.base.id,
    };
    const files = new Set<string>();
    const publish = async (version: string) => {
      const attachment = (name: string) => ({
        name,
        mimeType: "text/plain",
        bytes: Buffer.from(version + " " + name),
      });
      const result = await work.publishResult({
        ...scope,
        actorId: employeeId,
        operationKey: version,
        currencyId: f.base.id,
        price,
        original: attachment("original.txt"),
        preview: attachment("preview.txt"),
      });
      files.add(result.previewFileId);
      files.add(result.originalFileId);
      return result.id;
    };
    try {
      const invoiceId = await work.requestFixedResultPayment({
        ...scope,
        fileId: await publish("first"),
      });
      const first = await walletSettlement.prepare(input);
      expect(first.amount).toBe(price);
      const fileId = await publish("replacement");
      const revised = await walletSettlement.prepare(input);
      expect(revised.id).not.toBe(first.id);
      expect(revised.amount).toBe(price);
      expect(revised.work?.fileId).toBe(fileId);
      await expect(
        walletSettlement.pay({
          ...input,
          paymentIntentId: first.id,
          operationKey: randomUUID(),
        }),
      ).rejects.toThrow(/Conflict/);
      const balance = async () =>
        (await billing.transaction.availableBalance(f.client.id, f.base.id))
          .available;
      expect(await balance()).toBe("150");
      expect(await publish("replacement")).toBe(fileId);
      const confirmation = {
        ...input,
        paymentIntentId: revised.id,
        operationKey: randomUUID(),
      };
      const receipt = await walletSettlement.pay(confirmation);
      expect((await walletSettlement.pay(confirmation)).id).toBe(receipt.id);
      expect(await balance()).toBe("145");
      expect(
        await walletSettlement.paidPurchase(f.order.id, invoiceId),
      ).toMatchObject({
        receiptId: receipt.id,
        terms: { amount: price, work: { fileId } },
      });
    } finally {
      for (const id of files) {
        await purgePrivateFileFixture(commerce.order.modules.fileStorage.file, {
          id,
        });
      }
    }
  }));

it("settles a merchandise sale once and preserves the accepted line price after a catalog change", () =>
  isolated(async () => {
    const f = await sale();
    const { order, attr } = f;
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: order.id,
      currencyId: f.base.id,
    };
    const service = commerce.order.walletSettlement;
    const preview = await service.preview(input);
    expect(
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [order.id],
      }),
    ).toEqual([]);
    const quote = await service.prepare(input);
    expect(quote.id).not.toBe(preview.id);
    expect(await service.prepare(input)).toEqual(quote);
    expect(await commerce.order.findById({ id: quote.id })).toBeFalsy();
    const [saved] =
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [order.id],
      });
    expect(saved.terms).toEqual(quote);
    expect(saved).toMatchObject({
      status: "requires_confirmation",
      receiptId: null,
    });
    expect(
      await billing.invoice.findById({ id: saved.invoiceId }),
    ).toMatchObject({
      provider: "wallet",
      status: "draft",
      amount: 100,
    });
    const cmd = {
      ...input,
      paymentIntentId: quote.id,
      operationKey: randomUUID(),
    };
    const posted = await service.pay(cmd);
    expect(
      await billing.invoice.findById({ id: saved.invoiceId }),
    ).toMatchObject({
      provider: "wallet",
      status: "paid",
      providerId: posted.id,
    });
    expect(
      await billing.paymentIntent.findById({ id: quote.id }),
    ).toMatchObject({
      status: "succeeded",
    });
    expect((await service.pay(cmd)).id).toBe(posted.id);
    expect(await service.paidCheckouts([order.id])).toEqual([{ terms: quote }]);
    await expect(
      service.pay({ ...cmd, operationKey: randomUUID() }),
    ).rejects.toThrow("already");
    await commerce.attribute.update({ id: attr.id, data: { number: "120" } });
    const history = await service.history({
      orderId: order.id,
      includeExpenses: false,
    });
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      purpose: "purchase",
      transactionId: posted.id,
      orderLineId: quote.lines[0].lineId,
      amount: "100",
    });
    expect(history.totals[f.base.id]).toMatchObject({
      paid: "100",
      refunded: "0",
      net: "100",
    });
    expect(
      (await billing.transaction.availableBalance(f.client.id, f.base.id))
        .available,
    ).toBe("50");
    expect(
      (await billing.transaction.availableBalance(f.recipient.id, f.base.id))
        .available,
    ).toBe("100");
  }));

it("stores the exact wallet amount in the Payment Intent, Invoice and ledger", () =>
  isolated(async () => {
    const f = await sale();
    const amount = "10.000000000000000001";
    await billing.currency.update({
      id: f.base.id,
      data: { minorUnitDigits: 18 },
    });
    await commerce.attribute.update({
      id: f.attr.id,
      data: { number: amount },
    });
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const settlement = commerce.order.walletSettlement;
    const quote = await settlement.prepare(input);
    const [attempt] =
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [input.orderId],
      });
    expect(quote.amount).toBe(amount);
    expect(await billing.paymentIntent.repository.walletAmount(quote.id)).toBe(
      amount,
    );
    expect(await billing.invoice.walletAmount(attempt.invoiceId)).toBe(amount);
    const receipt = await settlement.pay({
      ...input,
      paymentIntentId: quote.id,
      operationKey: randomUUID(),
    });
    expect(receipt.amount).toBe(amount);
    expect(
      (
        await settlement.history({
          orderId: input.orderId,
          includeExpenses: false,
        })
      ).items,
    ).toEqual([expect.objectContaining({ source: "wallet", amount })]);
  }));

it("requires a new cart confirmation before preparing a wallet payment for an equal-priced weekly offer", () =>
  isolated(async () => {
    const f = await sale({ interval: "month" });
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const settlement = commerce.order.walletSettlement;
    const monthly = await settlement.preview(input);
    const lineId = monthly.lines[0].lineId!;
    await commerce.ordersToProducts.updateSelection({
      id: lineId,
      data: { quoteVersion: monthly.offerVersion },
    });
    await commerce.attribute.update({
      id: f.intervalAttributeId!,
      data: { string: { ru: "week" } },
    });
    await expect(settlement.prepare(input)).rejects.toThrow(
      "Offer terms changed",
    );
    const attempts =
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [f.order.id],
      });
    expect(attempts).toEqual([]);

    const weekly = await commerce.storesToProducts.quote({
      lineId,
      offerId: monthly.lines[0].offerId,
      currencyId: f.base.id,
      quantity: 1,
    });
    expect(weekly.version).not.toBe(monthly.offerVersion);
    expect(weekly.subscriptionInterval).toBe("week");
    await commerce.ordersToProducts.updateSelection({
      id: lineId,
      data: { quoteVersion: weekly.version },
    });
    const confirmed = await settlement.prepare(input);
    expect(confirmed).toMatchObject({
      interval: "week",
      amount: monthly.amount,
      offerVersion: weekly.version,
    });
    await expect(
      billing.paymentIntent.findById({ id: confirmed.id }),
    ).resolves.toMatchObject({
      interval: "week",
      status: "requires_confirmation",
    });
  }));

it("settles a subscription from its selected wallet and retains its paid interval", () =>
  isolated(async () => {
    const f = await sale({ interval: "four_weeks" });
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const settlement = commerce.order.walletSettlement;
    await expect(settlement.options(input)).resolves.toMatchObject({
      currencyId: f.base.id,
      settlementWalletId: f.recipient.id,
      interval: "four_weeks",
    });
    const previous = await settlement.prepare({
      ...input,
      subscriptionSnapshot: { digest: "old" },
    });
    const acceptedInput = {
      ...input,
      subscriptionSnapshot: async () => ({ digest: "accepted" }),
    };
    const quote = await settlement.prepare(acceptedInput);
    expect(quote.id).not.toBe(previous.id);
    await expect(settlement.prepare(acceptedInput)).resolves.toEqual(quote);
    await expect(
      billing.paymentIntent.findById({ id: previous.id }),
    ).resolves.toMatchObject({ status: "canceled" });
    const attempts =
      await commerce.ordersToBillingModulePaymentIntents.walletCheckouts({
        orderIds: [f.order.id],
      });
    const attempt = attempts.find((entry) => entry.terms.id === quote.id)!;
    expect(
      await settlement.paidPurchase(f.order.id, attempt.invoiceId),
    ).toBeUndefined();
    expect(attempt.terms).toEqual(quote);
    await expect(
      billing.paymentIntent.findById({ id: quote.id }),
    ).resolves.toMatchObject({
      type: "one_off",
      checkoutProvider: "wallet",
      interval: "four_weeks",
      checkoutMetadata: { walletSubscription: { digest: "accepted" } },
    });
    const command = {
      ...input,
      paymentIntentId: quote.id,
      operationKey: randomUUID(),
    };
    await commerce.attribute.update({
      id: f.intervalAttributeId!,
      data: { string: { en: "month" } },
    });
    await expect(settlement.pay(command)).rejects.toThrow(
      "changed after checkout",
    );
    await expect(
      billing.walletsToCurrencies.total(f.client.id, f.base.id),
    ).resolves.toBe("150");
    await commerce.attribute.update({
      id: f.intervalAttributeId!,
      data: { string: { en: "four_weeks" } },
    });
    const receipt = await settlement.pay(command);
    await expect(settlement.pay(command)).resolves.toMatchObject({
      id: receipt.id,
    });
    await expect(
      settlement.paidPurchase(f.order.id, attempt.invoiceId),
    ).resolves.toEqual({
      terms: quote,
      invoiceId: attempt.invoiceId,
      receiptId: receipt.id,
    });
    await expect(
      settlement.paidPurchase(f.order.id, randomUUID()),
    ).resolves.toBeUndefined();
    await expect(
      billing.walletsToCurrencies.total(f.client.id, f.base.id),
    ).resolves.toBe("50");
    await expect(
      billing.walletsToCurrencies.total(f.recipient.id, f.base.id),
    ).resolves.toBe("100");
    await commerce.attribute.update({
      id: f.intervalAttributeId!,
      data: { string: { en: "month" } },
    });
    const { accepted, order } = await commerce.order.acceptSubscriptionPeriod({
      id: f.order.id,
      expectedInvoiceId: null,
    });
    expect(accepted).toBe(true);
    expect(order.subscriptionPeriodInvoiceId).toBe(attempt.invoiceId);
    expect(
      new Date(order.subscriptionPeriodEndsAt!).getTime() -
        new Date(order.subscriptionPeriodStartsAt!).getTime(),
    ).toBe(28 * 86400 * 1000);
  }));

it.each([
  ["sender", true],
  ["sender", false],
  ["recipient", true],
] as const)(
  "settles the principal and retains the accepted terms for the %s service fee (%s)",
  (payer, refundable) =>
    isolated(async () => {
      const f = await sale();
      const hold = await billing.transaction.createFinancialRecord({
        data: {
          currencyId: f.base.id,
          kind: "reserve",
          state: "held",
          purpose: "agent-work",
          amount: "30",
        },
      });
      await billing.transactionsToWallets.attachParticipants(hold.id, {
        senderWalletId: f.client.id,
        recipientWalletId: f.recipient.id,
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
        customerId: f.customerId,
        payerWalletId: f.client.id,
        orderId: f.order.id,
        currencyId: f.base.id,
        offerId: f.published.offerId,
      };
      const quote = await commerce.order.walletSettlement.prepare(input);
      const tx = consistencyContext.getStore()!.database!;
      const [record] = await tx
        .select({
          id: OrderPayment.id,
          terms: OrderPayment.walletPurchaseTerms,
        })
        .from(OrderPayment)
        .where(eq(OrderPayment.billingModulePaymentIntentId, quote.id));
      expect(record.terms?.bank?.fees).toHaveLength(1);
      expect(JSON.stringify(record.terms)).not.toMatch(
        /"(?:id|[a-zA-Z]+Id)"\s*:/,
      );

      expect(await commerce.order.walletSettlement.prepare(input)).toEqual(
        quote,
      );
      expect(quote.expiresAt).toBe(validUntil);
      const clock = jest
        .spyOn(Date, "now")
        .mockReturnValue(Date.parse(validUntil));
      try {
        await expect(
          commerce.order.walletSettlement.pay({
            ...input,
            paymentIntentId: quote.id,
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
      const payment = {
        ...input,
        paymentIntentId: quote.id,
        operationKey: randomUUID(),
      };
      const receipt = await commerce.order.walletSettlement.pay(payment);
      const replay = await commerce.order.walletSettlement.pay(payment);
      expect(replay.id).toBe(receipt.id);
      const [storedCharge] = await tx
        .select({ label: Transaction.chargeLabel })
        .from(TransactionLinks)
        .innerJoin(
          Transaction,
          eq(Transaction.id, TransactionLinks.targetTransactionId),
        )
        .where(
          and(
            eq(TransactionLinks.sourceTransactionId, receipt.id),
            eq(TransactionLinks.variant, "charge"),
          ),
        );
      const [feeAssignment] = await tx
        .select({ id: CheckoutWallet.id })
        .from(CheckoutWallet)
        .where(
          and(
            eq(CheckoutWallet.orderPaymentAllocationId, record.id),
            eq(CheckoutWallet.variant, "fee-recipient"),
          ),
        );
      expect(storedCharge?.label).toBe("fee:0");
      expect(storedCharge?.label).toBe(quote.charges[0].id);
      expect(feeAssignment.id).not.toBe(storedCharge?.label);
      expect(receipt.walletPosting?.charges[0]?.id).toBe(storedCharge?.label);
      expect(receipt.walletPosting?.movements[1]?.chargeId).toBe(
        storedCharge?.label,
      );
      expect(
        (await billing.transaction.availableBalance(f.bank.id, f.base.id))
          .available,
      ).toBe("2");
      const terms = await commerce.order.walletSettlement.acceptedForReceipts([
        receipt.id,
      ]);
      expect(terms.get(receipt.id)?.storeId).toBe(f.merchant.id);
      expect(terms.get(receipt.id)?.bank?.storeId).toBe(f.store.id);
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
      const history = await commerce.order.walletSettlement.history({
        orderId: f.order.id,
        includeExpenses: true,
        sellerStoreId: f.merchant.id,
      });
      expect(
        history.items.find((row) => row.purpose === "service-fee"),
      ).toMatchObject({
        chargeId: storedCharge?.label,
        feePayer: payer,
        feeRecipientStoreId: f.store.id,
      });
      expect(
        history.items.find((row) => row.purpose === "refund")
          ?.originalReceiptId,
      ).toBeUndefined();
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
        total: payer === "sender" ? "48" : "50",
        held: "30",
        available: payer === "sender" ? "18" : "20",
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
      ).toBe("2");
    }),
);
it("rejects direct checkout when servicing changes and leaves the order unpaid", () =>
  isolated(async () => {
    const f = await sale();
    const settlement = commerce.order.walletSettlement;
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const q = await settlement.prepare(input);
    expect(q.servicing?.storeId).toBe(f.store.id);
    await f.wallets.assign({
      storeId: f.merchant.id,
      walletId: f.client.id,
      role: "servicing",
    });
    await expect(
      settlement.pay({
        ...input,
        paymentIntentId: q.id,
        operationKey: randomUUID(),
      }),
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
it.each([false, true])(
  "matches refunded fees against the original Billing receipt (historic labels: %s)",
  (historicLabels) =>
    isolated(async () => {
      const f = await sale();
      const settlement = commerce.order.walletSettlement;
      await commerce.storesToProducts.bank.publish({
        ...f.published,
        currencyId: f.base.id,
        fees: [
          {
            kind: "fixed",
            value: "2",
            basis: "source",
            payer: "sender",
            refundable: false,
          },
          {
            kind: "fixed",
            value: "3",
            basis: "source",
            payer: "recipient",
            refundable: true,
          },
        ],
      });
      const input = {
        customerId: f.customerId,
        payerWalletId: f.client.id,
        orderId: f.order.id,
        currencyId: f.base.id,
        offerId: f.published.offerId,
      };
      const checkout = await settlement.prepare(input);
      const purchase = await settlement.pay({
        ...input,
        paymentIntentId: checkout.id,
        operationKey: randomUUID(),
      });
      if (historicLabels) {
        const tx = consistencyContext.getStore()!.database!;
        await tx
          .update(Transaction)
          .set({ chargeLabel: randomUUID() })
          .where(
            inArray(
              Transaction.id,
              tx
                .select({ id: TransactionLinks.targetTransactionId })
                .from(TransactionLinks)
                .where(
                  and(
                    eq(TransactionLinks.sourceTransactionId, purchase.id),
                    eq(TransactionLinks.variant, "charge"),
                    eq(TransactionLinks.orderIndex, 1),
                  ),
                ),
            ),
          );
      }
      const original = await billing.transaction.findByIdReceipt({
        id: purchase.id,
      });
      const fee = original?.walletPosting?.charges[1];
      if (!fee?.payerWalletId || !fee.recipientWalletId) {
        throw new Error("Missing the posted checkout fee");
      }
      const refund = await billing.transaction.postWalletOperation({
        operationType: "refund",
        operationKey: randomUUID(),
        purpose: "product return",
        senderWalletId: f.recipient.id,
        recipientWalletId: f.client.id,
        currencyId: f.base.id,
        amount: "40",
        charges: [
          {
            id: fee.id,
            currencyId: fee.currencyId,
            amount: "0.8",
            payerWalletId: fee.recipientWalletId,
            recipientWalletId: fee.payerWalletId,
          },
        ],
        movements: [
          {
            fromWalletId: f.recipient.id,
            toWalletId: f.client.id,
            currencyId: f.base.id,
            amount: "40",
          },
          {
            fromWalletId: fee.recipientWalletId,
            toWalletId: fee.payerWalletId,
            currencyId: fee.currencyId,
            amount: "0.8",
            chargeId: fee.id,
          },
        ],
      });
      await billing.transactionsToTransactions.create({
        data: {
          variant: "refund",
          targetTransactionId: purchase.id,
          sourceTransactionId: refund.id,
        },
      });
      await commerce.ordersToBillingModuleTransactions.create({
        data: {
          variant: "refund",
          orderId: f.order.id,
          transactionId: refund.id,
        },
      });
      const history = await settlement.history({
        orderId: f.order.id,
        includeExpenses: false,
      });
      expect(
        history.items.find((row) => row.purpose === "refund"),
      ).toMatchObject({ amount: "40", originalReceiptId: purchase.id });
      expect(
        history.items.find((row) => row.purpose === "purchase"),
      ).toMatchObject({ refundedAmount: "40" });
      expect(
        history.items.find((row) => row.purpose === "fee-refund"),
      ).toMatchObject({
        chargeId: fee.id,
        amount: "0.8",
        originalReceiptId: purchase.id,
        feePayer: "recipient",
        feeRecipientStoreId: f.store.id,
      });
      expect(
        history.items.find(
          (row) => row.purpose === "service-fee" && row.chargeId === fee.id,
        ),
      ).toMatchObject({ chargeId: fee.id, refundedAmount: "0.8" });
      expect(history.totals[f.base.id]).toMatchObject({
        paid: "100",
        refunded: "40",
        net: "60",
      });
    }),
);
it("rolls back a debit and order allocation when delivery fails, then accepts the same confirmation", () =>
  isolated(async () => {
    const f = await sale();
    const service = commerce.order.walletSettlement;
    const input = {
      customerId: f.customerId,
      payerWalletId: f.client.id,
      orderId: f.order.id,
      currencyId: f.base.id,
    };
    const q = await service.prepare(input);
    const cmd = { ...input, paymentIntentId: q.id, operationKey: randomUUID() };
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
      currencyId: f.base.id,
      role: "revenue",
    });
    const quote = await service.quote(payout);
    expect(quote.payoutStoreId).toBe(issuer.id);
    const { receipt } = await service.confirm({
      senderWalletId: f.client.id,
      quoteId: quote.id,
      operationKey: randomUUID(),
    });
    const [a, b, c] = await Promise.all([
      commerce.order.create({ data: {} }),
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
    };
    const line = await commerce.ordersToProducts.createSelection({
      data: { orderId: a.id, productId: f.product.id },
    });
    const row = await allocation.allocate({ ...first, orderLineId: line.id });
    const replay = await allocation.allocate({
      ...first,
      orderLineId: line.id,
    });
    expect(replay.id).toBe(row.id);
    expect(await allocation.findAllocations({ orderId: a.id })).toEqual([
      expect.objectContaining({
        orderLineId: line.id,
        transactionId: receipt.id,
        amount: expect.stringMatching(/^6(\.0+)?$/),
      }),
    ]);
    const otherLine = await commerce.ordersToProducts.createSelection({
      data: { orderId: b.id, productId: f.product.id },
    });
    await commerce.ordersToProductsToBillingModuleTransactions.create({
      data: {
        variant: "allocation",
        ordersToProductsId: otherLine.id,
        billingModuleTransactionId: row.transactionId,
      },
    });
    expect(
      (await allocation.findAllocations({ receiptIds: [receipt.id] })).map(
        (entry) => entry.orderLineId,
      ),
    ).toEqual([line.id]);
    const stored = await allocation.findById({ id: row.id });
    expect(stored?.transactionId).not.toBe(receipt.id);
    expect(stored).not.toHaveProperty("amount");
    expect(
      (await billing.transaction.findByIdReceipt({ id: stored!.transactionId }))
        ?.kind,
    ).toBe("allocation");
    await expect(
      allocation.allocate({ ...first, orderId: b.id, orderLineId: line.id }),
    ).rejects.toThrow("line");
    await allocation.allocate({
      ...first,
      orderId: b.id,
      amount: "4",
    });
    await expect(
      allocation.allocate({ ...first, orderId: c.id, amount: "1" }),
    ).rejects.toThrow("exceed");
    await expect(
      allocation.allocate({
        ...first,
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
      customerId: f.customerId,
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
      service.pay({
        ...input,
        paymentIntentId: q.id,
        operationKey: randomUUID(),
      }),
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
it("serializes simultaneous allocation requests in separate database transactions", async () => {
  const db = getDrizzle({});
  const { currency, order, receipt } = await withConsistencyTransaction(
    db,
    async () => {
      const currency = await billing.currency.create({
        data: {
          slug: randomUUID(),
          symbol: "U",
          title: "Allocation test currency",
          minorUnitDigits: 2,
        },
      });
      const order = await commerce.order.create({ data: {} });
      const receipt = await billing.transaction.createFinancialRecord({
        data: {
          kind: "transfer",
          state: "posted",
          purpose: "agent-work",
          amount: "4",
          currencyId: currency.id,
        },
      });
      return { currency, order, receipt };
    },
  );
  const service = commerce.ordersToBillingModuleTransactions;
  try {
    const input = {
      purpose: "work-expense" as const,
      orderId: order.id,
      transactionId: receipt.id,
      currencyId: currency.id,
      amount: "3",
    };
    const [a, b] = await Promise.all([
      service.allocate(input),
      service.allocate(input),
    ]);
    expect(a.id).toBe(b.id);
    await billing.transactionsToTransactions.create({
      data: {
        variant: "allocation",
        sourceTransactionId: a.transactionId,
        targetTransactionId: receipt.id,
      },
    });
    const allocations = await service.findAllocations({
      receiptIds: [receipt.id],
    });
    expect(allocations).toEqual([
      expect.objectContaining({
        id: a.id,
        transactionId: receipt.id,
        currencyId: currency.id,
      }),
    ]);
    expect(Number(allocations[0].amount)).toBe(3);
  } finally {
    await db.transaction(async (tx) => {
      const assigned = await tx
        .select({ id: OrderTransaction.transactionId })
        .from(OrderTransaction)
        .where(eq(OrderTransaction.orderId, order.id));
      await removeFixtureWalletPayments(
        tx,
        [receipt.id, ...assigned.map(({ id }) => id)],
        [currency.id],
      );
      await tx
        .delete(OrderTransaction)
        .where(eq(OrderTransaction.orderId, order.id));
      await tx.delete(Transaction).where(
        inArray(
          Transaction.id,
          assigned.map((a) => a.id),
        ),
      );
      await tx.delete(Transaction).where(eq(Transaction.id, receipt.id));
      await tx.delete(Order).where(eq(Order.id, order.id));
      await tx.delete(Currency).where(eq(Currency.id, currency.id));
    });
  }
});
it("serializes parallel confirmations, publications and servicing periods while preserving the original bank and fee recipient", async () => {
  const db = getDrizzle({});
  const f = await withConsistencyTransaction(db, async () => {
    const initial = await fixture();
    const nextBank = await commerce.store.create({
      data: { slug: randomUUID() },
    });
    const feeWallet = await billing.wallet.createWithCurrencies([
      initial.base.id,
    ]);
    const feeProduct = await commerce.product.create({
      data: { kind: "service", type: "one_off", slug: randomUUID() },
    });
    const feeOffer = await commerce.storesToProducts.create({
      data: {
        storeId: nextBank.id,
        productId: feeProduct.id,
        sku: randomUUID(),
        settings: { standalone: true },
      },
    });
    await initial.wallets.assign({
      role: "commission",
      storeId: nextBank.id,
      walletId: feeWallet.id,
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
      senderWalletId: f.client.id,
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
    await assign(f.nextBank.id);
    expect(
      (
        await f.wallets.current({ walletId: f.client.id, role: "servicing" })
      ).map((p) => p.storeId),
    ).toEqual([f.nextBank.id]);
    const replay = await service.confirm(input);
    expect(replay.receipt.id).toBe(a.receipt.id);
    expect(replay.quote).toMatchObject({
      storeId: f.store.id,
      senderAssignmentId: original.id,
      versionId: quote.versionId,
      debit: "102",
      credit: "100",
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
      const quotes = tx
        .select({ id: Order.id })
        .from(Order)
        .where(sql`${Order.bankQuote}->>'senderWalletId' = ${f.client.id}`);
      await tx
        .delete(OrderTransaction)
        .where(inArray(OrderTransaction.orderId, quotes));
      await tx
        .delete(Order)
        .where(sql`${Order.bankQuote}->>'senderWalletId' = ${f.client.id}`);
      const transactionIds = tx
        .select({ id: Denominations.transactionId })
        .from(Denominations)
        .where(inArray(Denominations.currencyId, [f.base.id, f.target.id]));
      await removeFixtureWalletPayments(
        tx,
        (await transactionIds).map(({ id }) => id),
        [f.base.id, f.target.id],
      );
      await tx
        .delete(TransactionLinks)
        .where(inArray(TransactionLinks.sourceTransactionId, transactionIds));
      await tx
        .delete(Transaction)
        .where(inArray(Transaction.id, transactionIds));
      const attributes = await tx
        .select({ id: OfferAttribute.attributeId })
        .from(OfferAttribute)
        .where(
          inArray(OfferAttribute.storesToProductsId, [
            f.service.id,
            f.feeOffer.id,
          ]),
        );
      const priceIds = attributes.map((attribute) => attribute.id);
      await tx
        .delete(OfferAttribute)
        .where(inArray(OfferAttribute.attributeId, priceIds));
      await tx
        .delete(PriceCurrency)
        .where(inArray(PriceCurrency.attributeId, priceIds));
      await tx.delete(Attribute).where(inArray(Attribute.id, priceIds));
      await tx.delete(AssignmentCurrency).where(
        inArray(
          AssignmentCurrency.storesToBillingModuleWalletsId,
          tx
            .select({ id: Assignment.id })
            .from(Assignment)
            .where(inArray(Assignment.storeId, [f.store.id, f.nextBank.id])),
        ),
      );
      await tx
        .delete(Assignment)
        .where(inArray(Assignment.storeId, [f.store.id, f.nextBank.id]));
      const ids = [f.client.id, f.recipient.id, f.bank.id, f.feeWallet.id];
      await tx.delete(Balance).where(inArray(Balance.walletId, ids));
      await tx.delete(Wallet).where(inArray(Wallet.id, ids));
      await tx
        .delete(Offer)
        .where(inArray(Offer.id, [f.service.id, f.feeOffer.id]));
      await tx
        .delete(Product)
        .where(inArray(Product.id, [f.product.id, f.feeOffer.productId]));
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
      senderWalletId: f.client.id,
      quoteId: accepted.id,
      operationKey: randomUUID(),
    };
    const sent = await bank.confirm(input);
    expect(sent.quote).toMatchObject({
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

it("honors the bank and historical version across new publications, closed sides and expiry", () =>
  isolated(async () => {
    const f = await fixture();
    const other = await fixture();
    const bank = commerce.storesToProducts.bank;
    const offer = {
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
    };
    const first = await bank.publish({
      ...offer,
      ask: "90",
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
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      ask: "93",
    });
    const buy = {
      ...f.request,
      operationType: "exchange" as const,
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
      await billing.wallet.updateCurrencyPolicy(wallet.id, [
        other.base.id,
        other.target.id,
        f.base.id,
        f.target.id,
      ]);
    }
    for (const currencyId of [f.base.id, f.target.id]) {
      await other.wallets.assign({
        storeId: other.store.id,
        role: "bank-settlement",
        walletId: other.bank.id,
        currencyId,
      });
    }
    const buyFromOther = {
      ...buy,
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
      senderWalletId: f.client.id,
      operationKey: randomUUID(),
    };
    const posted = await bank.confirm(cmd);
    expect(posted.quote).toMatchObject({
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
        .update(Order)
        .set({ bankQuote: { ...terms, expiresAt: new Date(0).toISOString() } })
        .where(eq(Order.id, terms.id));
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
    const receiver = await billing.wallet.createWithCurrencies([f.target.id]);
    const third = await commerce.store.create({ data: { slug: randomUUID() } });
    await f.wallets.assign({
      storeId: third.id,
      walletId: receiver.id,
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
    const offer = {
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      bid: "90",
      ask: "91",
    };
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
      senderWalletId: f.client.id,
      quoteId: original.id,
      operationKey: randomUUID(),
    };
    const paid = await bank.confirm(cmd);
    expect(paid.quote).toMatchObject({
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
    const failure = jest
      .spyOn(commerce.order, "acceptBankQuote")
      .mockRejectedValueOnce(new Error("receipt link failed"));
    try {
      await expect(
        withConsistencyTransaction(commerce.order.repository.db, () =>
          bank.confirm(retry),
        ),
      ).rejects.toThrow("receipt link failed");
    } finally {
      failure.mockRestore();
    }
    expect(await balances()).toEqual(before);
    expect(
      await billing.transaction.walletOperationByKey(
        f.client.id,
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
      withConsistencyTransaction(commerce.order.repository.db, () =>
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
    const offer = {
      ...f.published,
      baseCurrencyId: f.base.id,
      quoteCurrencyId: f.target.id,
      bid: "90",
      ask: "91.25",
    };
    const sell = {
      ...f.request,
      operationType: "exchange" as const,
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
          senderWalletId: f.client.id,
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

it("preserves published prices when a catalog parent or a quoted currency is deleted", () =>
  isolated(async () => {
    const store = await commerce.store.create({ data: { slug: randomUUID() } });
    const product = await commerce.product.create({
      data: { slug: randomUUID(), kind: "service", type: "one_off" },
    });
    const createCurrency = () =>
      billing.currency.create({
        data: {
          slug: randomUUID(),
          symbol: "U",
          title: "Test unit",
          minorUnitDigits: 2,
        },
      });
    const base = await createCurrency();
    const quote = await createCurrency();
    const offer = await commerce.storesToProducts.create({
      data: { storeId: store.id, productId: product.id, sku: randomUUID() },
    });
    const filter = { storeId: store.id, offerId: offer.id };
    const price = await commerce.storesToProducts.bank.publish({
      ...filter,
      baseCurrencyId: base.id,
      quoteCurrencyId: quote.id,
      bid: "1",
      ask: "2",
      fees: [],
      quoteSeconds: 60,
    });
    for (const [service, id] of [
      [commerce.store, store.id],
      [commerce.product, product.id],
      [billing.currency, base.id],
      [billing.currency, quote.id],
    ] as const) {
      const removed = await service.delete({ id });
      expect(await service.findById({ id })).toBeFalsy();
      const version = { id, deletedAt: removed.deletedAt!.toISOString() };
      const tx = consistencyContext.getStore()!.database!;
      await tx.execute(sql`SAVEPOINT before_catalog_delete`);
      await expect(
        service.destroy({ ...version, confirm: true }),
      ).rejects.toMatchObject({
        cause: {
          code: "23503",
          message:
            "Conflict error. Deleting this record would erase a published bank price",
        },
      });
      await tx.execute(sql`ROLLBACK TO SAVEPOINT before_catalog_delete`);
      await tx.execute(sql`RELEASE SAVEPOINT before_catalog_delete`);
      await service.restore(version);
      expect(await service.findById({ id })).toMatchObject({
        id,
        deletedAt: null,
      });
      expect(
        await commerce.storesToProducts.bank.history(filter),
      ).toMatchObject([
        { id: price.id, baseCurrencyId: base.id, quoteCurrencyId: quote.id },
      ]);
    }
    const ordinaryStore = await commerce.store.create({
      data: { slug: randomUUID() },
    });
    const ordinaryProduct = await commerce.product.create({
      data: { slug: randomUUID() },
    });
    await commerce.storesToProducts.create({
      data: {
        storeId: ordinaryStore.id,
        productId: ordinaryProduct.id,
        sku: randomUUID(),
      },
    });
    await commerce.store.delete({ id: ordinaryStore.id });
    await commerce.product.delete({ id: ordinaryProduct.id });
    const unused = await createCurrency();
    await billing.currency.delete({ id: unused.id });
  }));

it("routes two currencies to different uncredited Store accounts that both accept either currency", () =>
  isolated(async () => {
    const f = await fixture();
    const wallet = () =>
      billing.wallet.createWithCurrencies([f.base.id, f.target.id]);
    const [first, second] = await Promise.all([wallet(), wallet()]);
    for (const [currencyId, walletId] of [
      [f.base.id, first.id],
      [f.target.id, second.id],
    ]) {
      await f.wallets.assign({
        storeId: f.store.id,
        walletId,
        currencyId,
        role: "revenue",
      });
      expect(
        (await f.wallets.settlement(f.store.id, "revenue", currencyId))
          ?.walletId,
      ).toBe(walletId);
    }
    const balances = await billing.walletsToCurrencies.find({
      params: {
        filters: {
          and: [
            {
              column: "walletId",
              method: "inArray",
              value: [first.id, second.id],
            },
          ],
        },
      },
    });
    expect(balances).toHaveLength(4);
    for (const walletId of [first.id, second.id]) {
      expect(
        balances
          .filter((row) => row.walletId === walletId)
          .map((row) => [row.currencyId, Number(row.amount)]),
      ).toEqual(
        expect.arrayContaining([
          [f.base.id, 0],
          [f.target.id, 0],
        ]),
      );
    }
  }));
