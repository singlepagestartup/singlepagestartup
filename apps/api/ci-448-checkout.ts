import "reflect-metadata";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import {
  defaultAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { createServices } from "@sps/rbac/backend/app/api/src/lib/services";
import type {
  IWalletCommand,
  IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import {
  walletAccounts,
  walletCommand,
} from "@sps/rbac/models/subject/sdk/server/src/lib/singlepage/wallet-accounts";

const file = path.resolve("../../.nx/issue-448-local/checkout-user.json");
const r = createServices(defaultAppAssembly);
const subject = r.subject;
const { ecommerce, billing } = subject.modules;
const filter = (column: string, value: string) => ({
  params: { filters: { and: [{ column, method: "eq" as const, value }] } },
});
type Actor = { id: string; token: string };
async function seed() {
  console.log("Checkout seed: creating four user accounts");
  const [role] = await r.role.find(filter("slug", "user"));
  assert(role);
  const suffix = randomUUID();
  async function person(name: string): Promise<Actor> {
    const row = await subject.create({ data: { variant: "default" } });
    const identity = await r.identity.create({
      data: {
        provider: "email",
        email: name + "-" + suffix + "@example.invalid",
      },
    });
    await subject.module.subjectsToIdentities.create({
      data: { subjectId: row.id, identityId: identity.id },
    });
    await subject.module.subjectsToRoles.create({
      data: { subjectId: row.id, roleId: role.id },
    });
    return {
      id: row.id,
      token: await signJwt(
        { subjectId: row.id, type: "access", lifetimeInSeconds: 86400 },
        process.env.RBAC_JWT_SECRET!,
      ),
    };
  }
  async function store(owner: Actor, name: string) {
    const row = await ecommerce.store.create({
      data: {
        slug: name.toLowerCase().replaceAll(" ", "-") + "-" + suffix,
        title: { en: name, ru: name },
      },
    });
    await subject.module.subjectsToEcommerceModuleStores.create({
      data: {
        subjectId: owner.id,
        ecommerceModuleStoreId: row.id,
        variant: "owner",
      },
    });
    return row;
  }
  const customer = await person("checkout-buyer");
  const seller = await person("checkout-seller");
  const banker = await person("checkout-banker");
  const issuer = await person("checkout-issuer");
  console.log(
    "Checkout seed: linking merchant, bank and issuer to their owners",
  );
  const merchant = await store(seller, "Checkout merchant");
  const bank = await store(banker, "Checkout bank");
  const issuingStore = await store(issuer, "Payout issuer");
  const [currency] = await billing.currency.find(filter("slug", "rub"));
  assert(currency, "Seed the basic wallet fixture first");
  const currencyId = currency.id;
  const instrument = await ecommerce.product.create({
    data: {
      slug: "checkout-transfer-" + suffix,
      kind: "service",
      type: "one_off",
    },
  });
  async function publish(sku: string, payer?: "sender" | "recipient") {
    const offer = await ecommerce.storesToProducts.create({
      data: {
        storeId: bank.id,
        productId: instrument.id,
        sku,
        settings: { standalone: true },
      },
    });
    await subject.walletAccounts.execute(banker.id, banker.token, {
      operation: "publish",
      storeId: bank.id,
      offerId: offer.id,
      currencyId,
      quoteSeconds: 1800,
      fees: payer
        ? [
            {
              kind: "fixed",
              value: "2",
              basis: "source",
              payer,
              refundable: true,
            },
          ]
        : [],
    });
    return offer;
  }
  console.log("Checkout seed: publishing the three transfer offers");
  const free = await publish("checkout-free");
  const senderFee = await publish("checkout-sender-2", "sender");
  const recipientFee = await publish("checkout-recipient-2", "recipient");
  async function wallet(owner: Actor, title: string) {
    const row = (await subject.walletAccounts.execute(owner.id, owner.token, {
      operation: "create",
      title,
      mode: "single",
      currencyIds: [currencyId],
    })) as { id: string };
    await subject.walletAccounts.execute(owner.id, owner.token, {
      operation: "assign",
      role: "servicing",
      storeId: bank.id,
      walletId: row.id,
    });
    return row.id;
  }
  console.log("Checkout seed: creating and assigning five serviced wallets");
  const source = await wallet(customer, "Checkout buyer");
  const revenue = await wallet(seller, "Checkout revenue");
  const replacement = await wallet(seller, "Replacement revenue");
  const fees = await wallet(banker, "Bank fees");
  const issuerWallet = await wallet(issuer, "Issuer account");
  for (const [owner, storeId, walletId, assignRole] of [
    [seller, merchant.id, revenue, "revenue"],
    [banker, bank.id, fees, "bank-settlement"],
    [issuer, issuingStore.id, issuerWallet, "revenue"],
  ] as const) {
    await subject.walletAccounts.execute(owner.id, owner.token, {
      operation: "assign",
      storeId,
      walletId,
      role: assignRole,
      currencyId,
    });
  }
  console.log(
    "Checkout seed: funding buyer and issuer and setting catalog prices",
  );
  await withConsistencyTransaction(getDrizzle({}), async () => {
    await billing.walletsToCurrencies.applyDelta(source, currencyId, "500");
    await billing.walletsToCurrencies.applyDelta(
      issuerWallet,
      currencyId,
      "20",
    );
  });
  const key = await ecommerce.attributeKey.create({
    data: { slug: "checkout-price-" + suffix, type: "price", field: "number" },
  });
  const price = await ecommerce.attribute.create({
    data: { slug: "checkout-price-" + suffix, number: "100" },
  });
  await ecommerce.attributeKeysToAttributes.create({
    data: { attributeId: price.id, attributeKeyId: key.id },
  });
  await ecommerce.attributesToBillingModuleCurrencies.create({
    data: { attributeId: price.id, billingModuleCurrencyId: currencyId },
  });
  async function sale(name: string) {
    console.log("Checkout seed: creating catalog offer for", name);
    const product = await ecommerce.product.create({
      data: {
        kind: "physical",
        type: "one_off",
        slug: "checkout-" + name + "-" + suffix,
        title: { ru: "Товар " + name, en: "Merchandise " + name },
      },
    });
    const offer = await ecommerce.storesToProducts.create({
      data: {
        storeId: merchant.id,
        productId: product.id,
        sku: "checkout-" + name,
      },
    });
    await ecommerce.storesToProductsToAttributes.create({
      data: { storesToProductsId: offer.id, attributeId: price.id },
    });
    console.log("Checkout seed: adding", name, "to the buyer cart");
    const { orderId } = await subject.ecommerceModuleOrderCreate({
      subjectId: customer.id,
      productId: product.id,
      storeId: merchant.id,
      offerId: offer.id,
      quantity: 1,
      billingModuleCurrencyId: currencyId,
    });
    const owners = await subject.module.subjectsToEcommerceModuleOrders.find(
      filter("ecommerceModuleOrderId", orderId),
    );
    const stores = await ecommerce.storesToOrders.find(
      filter("orderId", orderId),
    );
    assert.deepEqual(
      owners.map((row) => row.subjectId),
      [customer.id],
    );
    assert.deepEqual(
      stores.map((row) => row.storeId),
      [merchant.id],
    );
    console.log(
      "Checkout seed: verified buyer and merchant for",
      name,
      orderId,
    );
    return orderId;
  }
  const directOrder = await sale("direct");
  const recipientOrder = await sale("recipient");
  const browserOrder = await sale("browser");
  return {
    customer,
    seller,
    banker,
    issuer,
    currencyId,
    source,
    revenue,
    replacement,
    fees,
    issuerWallet,
    directOrder,
    recipientOrder,
    browserOrder,
    merchantId: merchant.id,
    merchantSlug: merchant.slug,
    bankId: bank.id,
    issuerId: issuingStore.id,
    freeId: free.id,
    senderFeeId: senderFee.id,
    recipientFeeId: recipientFee.id,
  };
}
type Fixture = Awaited<ReturnType<typeof seed>>;
async function request(actor: Actor, command?: IWalletCommand, expected = 200) {
  const response = await fetch(
    (process.env.API_SERVICE_URL ?? "http://127.0.0.1:24448") +
      "/api/rbac/subjects/" +
      actor.id +
      "/billing-module/accounts",
    {
      method: command ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + actor.token,
        "content-type": "application/json",
      },
      body: command ? JSON.stringify({ data: command }) : undefined,
    },
  );
  const result = await response.json();
  assert.equal(
    response.status,
    expected,
    JSON.stringify({
      operation: command?.operation,
      status: response.status,
      message: result.message,
    }),
  );
  return result.data;
}
async function cmd<T extends IWalletCommand>(
  actor: Actor,
  command: T,
): Promise<IWalletCommandResults[T["operation"]]> {
  return walletCommand({
    id: actor.id,
    host: process.env.API_SERVICE_URL || "http://127.0.0.1:24448",
    data: command,
    options: { headers: { Authorization: "Bearer " + actor.token } },
  });
}
async function balance(f: Fixture, actor: Actor, walletId: string) {
  const overview = await walletAccounts({
    id: actor.id,
    host: process.env.API_SERVICE_URL || "http://127.0.0.1:24448",
    options: { headers: { Authorization: "Bearer " + actor.token } },
  });
  const wallet = overview.wallets.find((w) => w.id === walletId);
  assert(wallet);
  const row = wallet.balances.find((b) => b.currencyId === f.currencyId);
  assert(row);
  return row.total;
}
async function http(f: Fixture) {
  for (const [orderId, offerId, netCredit] of [
    [f.directOrder, undefined, "100"],
    [f.recipientOrder, f.recipientFeeId, "98"],
  ] as const) {
    console.log("Checkout HTTP: checking order", orderId);
    const currencyId = f.currencyId,
      walletId = f.source;
    const options = await cmd(f.customer, {
      operation: "checkoutOptions",
      orderId,
      currencyId,
      offerId,
    });
    assert.equal(options?.storeId, f.merchantId);
    const q = await cmd(f.customer, {
      operation: "preparePayment",
      orderId,
      currencyId,
      walletId,
      offerId,
    });
    assert.equal(q.amount, "100");
    assert.equal(q.totalDebit, "100");
    assert.equal(q.netCredit, netCredit);
    assert.deepEqual(
      q.fees.map((row) => [row.amount, row.payer]),
      offerId ? [["2", "recipient"]] : [],
    );
    const confirm = {
      operation: "pay",
      orderId,
      currencyId,
      walletId,
      quoteId: q.quoteId,
      operationKey: randomUUID(),
    } as const;
    const receipt = await cmd(f.customer, confirm);
    assert.equal((await cmd(f.customer, confirm)).receiptId, receipt.receiptId);
    const history = await cmd(f.seller, {
      operation: "orderPayments",
      storeId: f.merchantId,
      orderId,
    });
    assert.equal(history.filter((row) => row.purpose === "purchase").length, 1);
    assert.equal(
      history.find((row) => row.purpose === "purchase")?.amount,
      "100",
    );
    await request(
      f.banker,
      {
        operation: "refund",
        storeId: f.bankId,
        orderId,
        transactionId: receipt.receiptId,
        amount: "1",
        operationKey: randomUUID(),
      },
      403,
    );
  }
  assert.equal(await balance(f, f.customer, f.source), "300");
  assert.equal(await balance(f, f.seller, f.revenue), "198");
  assert.equal(await balance(f, f.banker, f.fees), "2");
  console.log("Checkout HTTP: confirming payout and allocating to two orders");
  const q = await cmd(f.issuer, {
    operation: "quote",
    kind: "transfer",
    offerId: f.freeId,
    walletId: f.issuerWallet,
    recipientWalletId: f.source,
    currencyId: f.currencyId,
    targetCurrencyId: f.currencyId,
    quantity: "10",
    mode: "credit",
    purpose: "payout",
    payoutStoreId: f.issuerId,
  });
  const posted = await cmd(f.issuer, {
    operation: "confirm",
    quoteId: q.id,
    walletId: f.issuerWallet,
    operationKey: randomUUID(),
  });
  for (const [orderId, amount] of [
    [f.directOrder, "6"],
    [f.recipientOrder, "4"],
  ]) {
    const entry = {
      operation: "allocate",
      storeId: f.issuerId,
      transactionId: posted.receiptId,
      orderId,
      amount,
      currencyId: f.currencyId,
      purpose: "payout",
      allocationKey: orderId,
    } as const;
    assert.equal(
      (await cmd(f.issuer, entry)).id,
      (await cmd(f.issuer, entry)).id,
    );
    const holder = await cmd(f.customer, {
      operation: "orderPayments",
      orderId,
    });
    assert.equal(
      holder.find((row) => row.receiptId === posted.receiptId)?.amount,
      amount,
    );
  }
  assert.equal(await balance(f, f.issuer, f.issuerWallet), "10");
  assert.equal(await balance(f, f.customer, f.source), "310");
  console.log(
    "PASS HTTP purchases 100 / 100 with merchant fee 2, retry, wrong seller, issuer payout 10 allocated 6 + 4",
  );
}
async function accountTransfers(f: Fixture) {
  const browser: { recipient: Actor; usdId: string; rubId: string } =
    JSON.parse(
      await fs.readFile(
        path.join(path.dirname(file), "browser-user.json"),
        "utf8",
      ),
    );
  assert.equal(browser.rubId, f.currencyId);
  const suffix = randomUUID();
  const bank = await ecommerce.store.create({
    data: { slug: "sdk-bank-" + suffix, title: { en: "SDK transfer bank" } },
  });
  await subject.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: f.banker.id,
      ecommerceModuleStoreId: bank.id,
      variant: "owner",
    },
  });
  const instrument = await ecommerce.product.create({
    data: { slug: "sdk-transfer-" + suffix, kind: "service", type: "one_off" },
  });
  async function offer(currencyId: string, code: string) {
    const row = await ecommerce.storesToProducts.create({
      data: {
        storeId: bank.id,
        productId: instrument.id,
        sku: "sdk-transfer-" + code + "-" + suffix,
        settings: { standalone: true },
      },
    });
    await cmd(f.banker, {
      operation: "publish",
      storeId: bank.id,
      offerId: row.id,
      currencyId,
      fees: [],
      quoteSeconds: 1800,
    });
    return row.id;
  }
  async function account(
    owner: Actor,
    title: string,
    mode: "single" | "multi",
    currencyIds: string[],
  ) {
    const row = await cmd(owner, {
      operation: "create",
      title,
      mode,
      currencyIds,
    });
    await cmd(owner, {
      operation: "assign",
      storeId: bank.id,
      walletId: row.id,
      role: "servicing",
    });
    return row.id;
  }
  const rubOffer = await offer(f.currencyId, "rub");
  const usdOffer = await offer(browser.usdId, "usd");
  const sender = await account(f.issuer, "SDK transfer source", "single", [
    f.currencyId,
  ]);
  const receiver = await account(
    browser.recipient,
    "SDK transfer recipient",
    "multi",
    [f.currencyId, browser.usdId],
  );
  const commission = await account(
    f.banker,
    "SDK transfer commission",
    "single",
    [f.currencyId],
  );
  await cmd(f.banker, {
    operation: "assign",
    storeId: bank.id,
    walletId: commission,
    role: "commission",
    currencyId: f.currencyId,
  });
  const fund = (walletId: string, currencyId: string, amount: string) =>
    withConsistencyTransaction(getDrizzle({}), () =>
      billing.walletsToCurrencies.applyDelta(walletId, currencyId, amount),
    );
  const history = (owner: Actor, walletId: string) =>
    cmd(owner, { operation: "history", walletId, limit: 50 });
  const transfer = {
    operation: "quote",
    kind: "transfer",
    mode: "credit",
    walletId: sender,
    recipientWalletId: receiver,
    currencyId: f.currencyId,
    targetCurrencyId: f.currencyId,
    offerId: rubOffer,
    purpose: "SDK transfer",
    quantity: "50",
  } as const;
  const post = (quoteId: string) =>
    cmd(f.issuer, {
      operation: "confirm",
      walletId: sender,
      quoteId,
      operationKey: randomUUID(),
    });
  const overview = await walletAccounts({
    id: browser.recipient.id,
    host: process.env.API_SERVICE_URL || "http://127.0.0.1:24448",
    options: {
      headers: { Authorization: "Bearer " + browser.recipient.token },
    },
  });
  const empty = overview.wallets.find((row) => row.id === receiver);
  assert.equal(empty?.mode, "multi");
  assert.deepEqual(
    empty?.allowedCurrencyIds?.slice().sort(),
    [f.currencyId, browser.usdId].sort(),
  );
  assert(empty && empty.balances.every((row) => row.total === "0"));
  assert.equal((await history(browser.recipient, receiver)).items.length, 0);
  await fund(sender, f.currencyId, "1065");
  const free = await cmd(f.issuer, transfer);
  assert.deepEqual(
    [free.debit.amount, free.credit.amount, free.fees.length],
    ["50", "50", 0],
  );
  const first = await post(free.id);
  assert.equal(await balance(f, f.issuer, sender), "1015");
  assert.equal(await balance(f, browser.recipient, receiver), "50");
  await fund(receiver, browser.usdId, "1");
  const beforeSender = await history(f.issuer, sender);
  const beforeReceiver = await history(browser.recipient, receiver);
  assert(beforeSender.items.some((row) => row.id === first.receiptId));
  assert(beforeReceiver.items.some((row) => row.id === first.receiptId));
  await assert.rejects(
    () =>
      cmd(browser.recipient, {
        ...transfer,
        offerId: usdOffer,
        walletId: receiver,
        recipientWalletId: sender,
        currencyId: browser.usdId,
        targetCurrencyId: browser.usdId,
        quantity: "1",
      }),
    /Recipient wallet accepts: RUB/i,
  );
  assert.deepEqual(await history(f.issuer, sender), beforeSender);
  assert.deepEqual(await history(browser.recipient, receiver), beforeReceiver);
  const tariff = await cmd(f.banker, {
    operation: "publish",
    storeId: bank.id,
    offerId: rubOffer,
    currencyId: f.currencyId,
    fees: [
      {
        kind: "percentage",
        value: "1.5",
        basis: "source",
        payer: "sender",
        refundable: true,
      },
    ],
    quoteSeconds: 1800,
  });
  const paid = await cmd(f.issuer, { ...transfer, quantity: "1000" });
  assert.equal(paid.versionId, tariff.id);
  assert.deepEqual([paid.debit.amount, paid.credit.amount], ["1015", "1000"]);
  assert.deepEqual(
    paid.fees.map((fee) => [
      fee.amount,
      fee.currencyId,
      fee.payer,
      fee.recipientWalletId,
    ]),
    [["15", f.currencyId, "sender", commission]],
  );
  await post(paid.id);
  assert.equal(await balance(f, f.issuer, sender), "0");
  assert.equal(await balance(f, browser.recipient, receiver), "1050");
  assert.equal(await balance(f, f.banker, commission), "15");
  console.log(
    "PASS HTTP signed RUB 50 to empty multicurrency wallet, rejected USD to RUB-only preserves history, published SKU charges RUB 15 on 1000",
  );
}
async function storeScope(f: Fixture) {
  const {
    customer,
    seller,
    currencyId,
    source,
    revenue,
    replacement,
    bankId,
    merchantId,
    browserOrder: orderId,
  } = f;
  const secondStore = await ecommerce.store.create({
    data: {
      slug: "second-merchant-" + randomUUID(),
      title: { en: "Second seller store" },
    },
  });
  await subject.module.subjectsToEcommerceModuleStores.create({
    data: {
      subjectId: seller.id,
      ecommerceModuleStoreId: secondStore.id,
      variant: "owner",
    },
  });
  await cmd(seller, {
    operation: "assign",
    role: "revenue",
    storeId: secondStore.id,
    walletId: replacement,
    currencyId,
  });
  for (const [storeId, walletId] of [
    [merchantId, revenue],
    [secondStore.id, replacement],
  ]) {
    const rows = await cmd(seller, { operation: "storeAccounts", storeId });
    assert.deepEqual(
      rows
        .filter(
          (row) => row.role === "revenue" && row.currencyId === currencyId,
        )
        .map((row) => row.walletId),
      [walletId],
    );
  }
  assert.equal(await balance(f, customer, source), "500");
  assert.equal(await balance(f, seller, revenue), "0");
  assert.equal(await balance(f, seller, replacement), "0");
  const payment = { orderId, currencyId, walletId: source };
  const quote = await cmd(customer, {
    operation: "preparePayment",
    ...payment,
  });
  assert.equal(quote.amount, "100");
  const paid = await cmd(customer, {
    operation: "pay",
    ...payment,
    quoteId: quote.quoteId,
    operationKey: randomUUID(),
  });
  assert.equal(await balance(f, customer, source), "400");
  assert.equal(await balance(f, seller, revenue), "100");
  assert.equal(await balance(f, seller, replacement), "0");
  const saleHistory = { operation: "orderPayments", orderId } as const;
  const rows = await cmd(seller, { ...saleHistory, storeId: merchantId });
  assert.deepEqual(
    rows.map((row) => [row.purpose, row.receiptId, row.amount]),
    [["purchase", paid.receiptId, "100"]],
  );
  await request(seller, { ...saleHistory, storeId: secondStore.id }, 403);
  const wrongRefund = {
    operation: "refund",
    storeId: secondStore.id,
    orderId,
    transactionId: paid.receiptId,
    amount: "20",
    operationKey: randomUUID(),
  } as const;
  await request(seller, wrongRefund, 403);
  // A later order association grants store access, but the original sale still belongs to the first store.
  await ecommerce.storesToOrders.create({
    data: { storeId: secondStore.id, orderId },
  });
  assert.deepEqual(
    await cmd(seller, { ...saleHistory, storeId: secondStore.id }),
    [],
  );
  await request(seller, wrongRefund, 403);
  assert.deepEqual(
    await cmd(seller, { ...saleHistory, storeId: merchantId }),
    rows,
  );
  assert.equal(await balance(f, seller, revenue), "100");
  assert.equal(await balance(f, seller, replacement), "0");
  console.log(
    "PASS SDK two owned stores: only the original revenue wallet receives 100, a second store cannot read or refund this receipt",
  );

  const other = await cmd(customer, {
    operation: "create",
    title: "Second buyer account",
    mode: "single",
    currencyIds: [currencyId],
  });
  await cmd(customer, {
    operation: "assign",
    role: "servicing",
    storeId: bankId,
    walletId: other.id,
  });
  const transfer = {
    operation: "quote",
    kind: "transfer",
    mode: "credit",
    walletId: source,
    recipientWalletId: other.id,
    currencyId,
    targetCurrencyId: currencyId,
    offerId: f.freeId,
    quantity: "7.50",
    purpose: "Transfer between own accounts",
  } as const;
  const ownQuote = await cmd(customer, transfer);
  assert.deepEqual(
    [ownQuote.debit.amount, ownQuote.credit.amount, ownQuote.fees.length],
    ["7.5", "7.5", 0],
  );
  const confirm = {
    operation: "confirm",
    walletId: source,
    quoteId: ownQuote.id,
    operationKey: randomUUID(),
  } as const;
  const ownReceipt = await cmd(customer, confirm);
  assert.equal((await cmd(customer, confirm)).receiptId, ownReceipt.receiptId);
  assert.equal(await balance(f, customer, source), "392.5");
  assert.equal(await balance(f, customer, other.id), "7.5");
  const history = {
    operation: "history",
    walletId: source,
    limit: 30,
  } as const;
  const before = await cmd(customer, history);
  assert(
    before.items.some(
      (row) => row.id === paid.receiptId && row.storeId === bankId,
    ),
  );
  assert(
    before.items.some(
      (row) => row.id === ownReceipt.receiptId && row.storeId === bankId,
    ),
  );
  assert(
    (await cmd(customer, { ...history, walletId: other.id })).items.some(
      (row) => row.id === ownReceipt.receiptId,
    ),
  );
  await request(seller, history, 403);
  const pending = await cmd(customer, transfer);
  const overview = () =>
    walletAccounts({
      id: customer.id,
      host: process.env.API_SERVICE_URL || "http://127.0.0.1:24448",
      options: { headers: { Authorization: "Bearer " + customer.token } },
    });
  const account = (await overview()).wallets.find((row) => row.id === source);
  assert.equal(account?.bank?.id, bankId);
  const assignmentId = account?.bank?.assignmentId;
  assert(assignmentId);
  await cmd(customer, {
    operation: "endAssignment",
    id: assignmentId,
    walletId: source,
    storeId: bankId,
  });
  const terminated = (await overview()).wallets.find(
    (row) => row.id === source,
  );
  assert.equal(terminated?.ownerId, customer.id);
  assert.equal(terminated?.bank, null);
  await request(customer, transfer, 409);
  await request(
    customer,
    { ...confirm, quoteId: pending.id, operationKey: randomUUID() },
    409,
  );
  assert.deepEqual(await cmd(customer, history), before);
  assert.equal(await balance(f, customer, source), "392.5");
  assert.equal(await balance(f, customer, other.id), "7.5");
  console.log(
    "PASS SDK own-account transfer 7.50 and receipt retry; ending service preserves ownership, balances and bank history, and blocks both new and pending transfers",
  );
}
async function verify(f: Fixture) {
  const receipt = await cmd(f.customer, {
    operation: "orderPayments",
    orderId: f.browserOrder,
  });
  const original = receipt.find((row) => row.purpose === "purchase");
  assert(original);
  assert.equal(original.amount, "100");
  assert.equal(receipt.filter((row) => row.purpose === "purchase").length, 1);
  const paidFee = receipt.find((row) => row.purpose === "service-fee");
  assert.equal(paidFee?.amount, "2");
  assert.equal(paidFee?.feePayer, "sender");
  assert.equal(paidFee?.feeRecipientStoreId, f.bankId);
  const proof: {
    command: Extract<IWalletCommand, { operation: "refund" }>;
    receiptId: string;
  } = JSON.parse(
    await fs.readFile(
      path.join(path.dirname(file), "checkout-ui-refund.json"),
      "utf8",
    ),
  );
  assert.equal(proof.command.operation, "refund");
  assert.equal(proof.command.transactionId, original.receiptId);
  assert.equal(proof.command.orderId, f.browserOrder);
  assert.equal(proof.command.storeId, f.merchantId);
  assert.equal(proof.command.amount, "20");
  assert(proof.command.operationKey && proof.receiptId);
  const reversed = await cmd(f.seller, proof.command);
  assert.equal(reversed.receiptId, proof.receiptId);
  const after = await cmd(f.customer, {
    operation: "orderPayments",
    orderId: f.browserOrder,
  });
  const refunds = after.filter((row) => row.purpose === "refund");
  const feeRefunds = after.filter((row) => row.purpose === "fee-refund");
  assert.equal(refunds.length, 1);
  assert.equal(feeRefunds.length, 1);
  assert.equal(refunds[0].receiptId, proof.receiptId);
  assert.equal(refunds[0].amount, "20");
  assert.equal(feeRefunds[0].receiptId, proof.receiptId);
  const principal = after.find((row) => row.purpose === "purchase"),
    fee = after.find((row) => row.purpose === "service-fee");
  assert.equal(principal?.remainingRefundable, "80");
  assert.equal(fee?.remainingRefundable, "1.6");
  assert.equal(
    after.find((row) => row.purpose === "refund")?.originalReceiptId,
    original.receiptId,
  );
  assert.equal(
    after.find((row) => row.purpose === "fee-refund")?.amount,
    "0.4",
  );
  assert.equal(await balance(f, f.customer, f.source), "228.4");
  assert.equal(await balance(f, f.seller, f.revenue), "278");
  assert.equal(await balance(f, f.seller, f.replacement), "0");
  assert.equal(await balance(f, f.banker, f.fees), "3.6");
  console.log(
    "PASS HTTP partial refund 20 + 0.4, wallet replacement, party balances, per-line remainder, immutable original receipt and idempotent retry",
  );
}
try {
  const mode = process.argv[2] ?? "seed";
  if (mode === "seed") {
    const fixture = await seed();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(fixture), { mode: 0o600 });
    console.log(
      "PASS checkout fixtures with buyer, seller, bank and a separate payout issuer",
    );
  } else {
    const f = JSON.parse(await fs.readFile(file, "utf8")) as Fixture;
    if (mode === "http") await http(f);
    else if (mode === "accounts") await accountTransfers(f);
    else if (mode === "store-scope") await storeScope(f);
    else if (mode === "verify") await verify(f);
    else throw Error("Unknown checkout CI phase");
  }
} finally {
  console.log("Checkout CI: closing the Postgres connection");
  await getPostgresClient().end();
}
process.exit(0);
