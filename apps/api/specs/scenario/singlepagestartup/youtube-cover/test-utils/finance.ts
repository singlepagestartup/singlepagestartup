import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import Decimal from "decimal.js";
import { route as storesToProductsToAttributesRoute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/sdk/model";
import type { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";

type Subject = ReturnType<typeof createService>;

interface IActor {
  id: string;
  jwt: string;
}

interface IFinanceInput {
  subject: Subject;
  host: string;
  storeId: string;
  owner: IActor;
  buyer: IActor;
}

const priceRub = "500";
const fundingUsd = "20";
const rateRub = "100";

function session(host: string, actor: IActor) {
  const url = new URL(host);
  assert(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Local API required",
  );
  return {
    id: actor.id,
    host: url.origin,
    options: { headers: { Authorization: "Bearer " + actor.jwt } },
  };
}

async function balance(subject: Subject, walletId: string, currencyId: string) {
  const { total, held, available } =
    await subject.modules.billing.transaction.availableBalance(
      walletId,
      currencyId,
    );
  assert(new Decimal(held).isZero(), "Unexpected hold on " + walletId);
  assert(new Decimal(total).eq(available), "Balance mismatch on " + walletId);
  return new Decimal(available).toFixed();
}

async function setupBank(subject: Subject, rubId: string, usdId: string) {
  const { billing, ecommerce } = subject.modules;
  const bank = await ecommerce.store.create({
    data: {
      slug: "cover-bank-" + randomUUID(),
      title: { ru: "Демо-банк обложек", en: "Cover demo bank" },
    },
  });
  const treasury = await billing.wallet.createWithCurrencies([rubId, usdId]);
  for (const currencyId of [rubId, usdId]) {
    await ecommerce.storesToBillingModuleWallets.assign({
      storeId: bank.id,
      walletId: treasury.id,
      role: "bank-settlement",
      currencyId,
    });
  }
  // The bank's opening FX reserve is the only seeded balance.
  await billing.walletsToCurrencies.applyDelta(treasury.id, usdId, fundingUsd);

  async function offer(sku: string, title: string, deposit = false) {
    const product = await ecommerce.product.create({
      data: {
        kind: deposit ? "deposit" : "service",
        type: "one_off",
        slug: sku + "-" + randomUUID(),
        title: { ru: title },
      },
    });
    return ecommerce.storesToProducts.create({
      data: {
        storeId: bank.id,
        productId: product.id,
        sku: product.slug,
        settings: deposit ? {} : { standalone: true },
      },
    });
  }

  const rub = await offer("transfer-rub", "Перевод в рублях");
  const usd = await offer("transfer-usd", "Перевод в долларах");
  const exchange = await offer("rub-to-usd", "Покупка долларов");
  const terms = { storeId: bank.id, fees: [], quoteSeconds: 120 };
  for (const [offerId, currencyId] of [
    [rub.id, rubId],
    [usd.id, usdId],
  ]) {
    await ecommerce.storesToProducts.bank.publish({
      ...terms,
      offerId,
      currencyId,
    });
  }
  await ecommerce.storesToProducts.bank.publish({
    ...terms,
    offerId: exchange.id,
    baseCurrencyId: usdId,
    quoteCurrencyId: rubId,
    ask: rateRub,
  });

  const deposit = await offer("deposit-rub", "Пополнение счёта в рублях", true);
  const [existing] = await ecommerce.attributeKey.find({
    params: {
      filters: {
        and: [{ column: "slug", method: "eq", value: "price_formula" }],
      },
    },
  });
  const formulaKey =
    existing ??
    (await ecommerce.attributeKey.create({
      data: { slug: "price_formula", field: "formula" },
    }));
  assert.equal(formulaKey.field, "formula", "Expected a native price formula");
  const priceKey = await ecommerce.attributeKey.create({
    data: {
      slug: "deposit-price-" + randomUUID(),
      field: "number",
      type: "price",
    },
  });
  const formula = await ecommerce.attribute.create({
    data: { formula: "unit_price * quantity" },
  });
  // The storefront submits a quantity in kopecks.
  const price = await ecommerce.attribute.create({ data: { number: "0.01" } });
  await ecommerce.attributesToBillingModuleCurrencies.create({
    data: { attributeId: price.id, billingModuleCurrencyId: rubId },
  });
  const depositAttributePaths: string[] = [];
  for (const [attributeKeyId, attributeId] of [
    [formulaKey.id, formula.id],
    [priceKey.id, price.id],
  ]) {
    await ecommerce.attributeKeysToAttributes.create({
      data: { attributeKeyId, attributeId },
    });
    const link = await ecommerce.storesToProductsToAttributes.create({
      data: { storesToProductsId: deposit.id, attributeId },
    });
    depositAttributePaths.push(
      `${storesToProductsToAttributesRoute}/${link.id}`,
    );
  }
  await subject.protectedContent.issueRecordPermissions(depositAttributePaths);
  return {
    bankId: bank.id,
    treasuryId: treasury.id,
    transferRubId: rub.id,
    transferUsdId: usd.id,
    exchangeOfferId: exchange.id,
    depositOfferId: deposit.id,
    depositProductId: deposit.productId,
  };
}

export async function setupFinance({
  subject,
  owner,
  buyer,
  storeId,
  host,
}: IFinanceInput) {
  const ownerSession = session(host, owner);
  const buyerSession = session(host, buyer);
  assert.notEqual(owner.id, buyer.id);
  const { billing } = subject.modules;
  const currencies = await billing.currency.find({
    params: {
      filters: {
        and: [{ column: "slug", method: "inArray", value: ["rub", "usd"] }],
      },
    },
  });
  const rub = currencies.find((c) => c.slug === "rub");
  const usd = currencies.find((c) => c.slug === "usd");
  assert(
    rub && usd && usd.minorUnitDigits === 8,
    "Seed RUB and USD with 8-digit USD precision",
  );
  const rubId = rub.id;
  const usdId = usd.id;
  const bank = await setupBank(subject, rubId, usdId);

  async function open(
    actor: ReturnType<typeof session>,
    title: string,
    currencyIds: string[],
  ) {
    const { id: walletId } =
      await rbacModuleSubjectApi.billingModuleWalletCreate({
        ...actor,
        data: {
          title,
          currencyIds,
        },
      });
    await rbacModuleSubjectApi.billingModuleWalletFindByIdServicingStart({
      ...actor,
      billingModuleWalletId: walletId,
      data: {
        bankId: bank.bankId,
      },
    });
    return walletId;
  }
  const ownerWalletId = await open(ownerSession, "Личный счёт владельца", [
    rubId,
    usdId,
  ]);
  const buyerRubId = await open(buyerSession, "Покупатель обложки", [rubId]);
  const revenueId = await open(ownerSession, "Выручка за обложки", [rubId]);
  const workFundingId = await open(ownerSession, "Оплата работы дизайнера", [
    usdId,
  ]);
  for (const assignment of [
    { walletId: revenueId, currencyId: rubId, role: "revenue" },
    { walletId: workFundingId, currencyId: usdId, role: "work-funding" },
  ] as const) {
    await rbacModuleSubjectApi.ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate(
      {
        ...ownerSession,
        ecommerceModuleStoreId: storeId,
        data: assignment,
      },
    );
  }

  async function deposit(
    actor: ReturnType<typeof session>,
    walletId: string,
    amount: string,
  ) {
    assert.equal(await balance(subject, walletId, rubId), "0");
    const result = await rbacModuleSubjectApi.ecommerceModuleProductCheckout({
      ...actor,
      productId: bank.depositProductId,
      data: {
        storeId: bank.bankId,
        offerId: bank.depositOfferId,
        billingModuleCurrencyId: rubId,
        quantity: new Decimal(amount).times(100).toNumber(),
        depositWalletId: walletId,
        provider: "dummy",
        email: actor.id + "@example.test",
      },
    });
    const [invoice] = result.billingModule.invoices;
    assert.equal(invoice.provider, "dummy");
    assert.equal(invoice.status, "paid");
    assert(new Decimal(invoice.amount).eq(amount));
    assert.equal(await balance(subject, walletId, rubId), amount);
    return invoice.id;
  }

  const fundingRub = new Decimal(fundingUsd).mul(rateRub).toFixed();
  const ownerDepositId = await deposit(ownerSession, ownerWalletId, fundingRub);
  const buyerDepositId = await deposit(buyerSession, buyerRubId, priceRub);

  async function transfer(kind: "transfer" | "exchange") {
    const exchange = kind === "exchange";
    const terms = {
      recipientWalletId: exchange ? ownerWalletId : workFundingId,
      currencyId: exchange ? rubId : usdId,
      targetCurrencyId: usdId,
      offerId: exchange ? bank.exchangeOfferId : bank.transferUsdId,
      mode: "credit" as const,
      quantity: fundingUsd,
      purpose: exchange
        ? "Покупка долларов"
        : "Финансирование работы дизайнера",
    };
    const quote = exchange
      ? await rbacModuleSubjectApi.billingModuleWalletFindByIdExchangeQuote({
          ...ownerSession,
          billingModuleWalletId: ownerWalletId,
          data: terms,
        })
      : await rbacModuleSubjectApi.billingModuleWalletFindByIdTransferQuote({
          ...ownerSession,
          billingModuleWalletId: ownerWalletId,
          data: terms,
        });
    assert(
      new Decimal(quote.debit.amount).eq(exchange ? fundingRub : fundingUsd),
    );
    assert(new Decimal(quote.credit.amount).eq(fundingUsd));
    const confirmation = {
      quoteId: quote.id,
      operationKey: randomUUID(),
    };
    return exchange
      ? rbacModuleSubjectApi.billingModuleWalletFindByIdExchangeConfirm({
          ...ownerSession,
          billingModuleWalletId: ownerWalletId,
          data: confirmation,
        })
      : rbacModuleSubjectApi.billingModuleWalletFindByIdTransferConfirm({
          ...ownerSession,
          billingModuleWalletId: ownerWalletId,
          data: confirmation,
        });
  }
  const exchange = await transfer("exchange");
  assert.equal(await balance(subject, ownerWalletId, rubId), "0");
  assert.equal(await balance(subject, ownerWalletId, usdId), fundingUsd);
  assert.equal(await balance(subject, bank.treasuryId, rubId), fundingRub);
  assert.equal(await balance(subject, bank.treasuryId, usdId), "0");
  const funding = await transfer("transfer");
  assert.equal(await balance(subject, ownerWalletId, usdId), "0");
  assert.equal(await balance(subject, workFundingId, usdId), fundingUsd);
  assert.equal(await balance(subject, revenueId, rubId), "0");

  return {
    ...bank,
    storeId,
    rubId,
    usdId,
    ownerRubId: ownerWalletId,
    ownerUsdId: ownerWalletId,
    buyerRubId,
    revenueId,
    workFundingId,
    ownerDepositId,
    buyerDepositId,
    fundingRub,
    fundingUsd,
    priceRub,
    exchange,
    funding,
  };
}

interface IPaymentInput {
  subject: Subject;
  buyer: IActor;
  host: string;
  finance: Awaited<ReturnType<typeof setupFinance>>;
  orderId: string;
  paid: boolean;
  replay: boolean;
  workPayoutId: string;
  downloaded?: Buffer;
}

export async function verifyCover({
  subject,
  buyer,
  host,
  finance,
  orderId,
  workPayoutId,
  downloaded,
  replay,
  paid,
}: IPaymentInput) {
  const actor = session(host, buyer);
  const { ecommerce } = subject.modules;
  const { rubId, usdId, buyerRubId, revenueId, workFundingId } = finance;
  if (paid) {
    const deadline = Date.now() + 60000;
    let task;
    do {
      const current = await ecommerce.order.work.findByOrder(orderId);
      assert(current);
      task = await subject.modules.crm.task.findById({ id: current.taskId });
      if (task?.status === "closed") break;
      await delay(800);
    } while (Date.now() < deadline);
    assert.equal(
      task?.status,
      "closed",
      "The paid order must close its CRM task",
    );
    assert.equal(task?.outcome, "completed");
  }
  const work = await ecommerce.order.work.findByOrder(orderId);
  assert(work);
  assert.equal(work.state, paid ? "completed" : "awaiting-payment");
  assert.equal(Boolean(work.paid), paid);
  assert.equal(work.files.length, 2);
  assert.equal(work.customerId, buyer.id);
  assert.equal(work.storeId, finance.storeId);
  const latest = work.files.at(-1);
  assert(latest && !latest.invalidatedByCartEdit);
  assert.equal(Boolean(latest.releasedAt), paid);
  const scope = {
    ...actor,
    orderId,
    storeId: work.storeId,
    taskId: work.taskId,
  };
  const view = await rbacModuleSubjectApi.orderWork.read(scope);
  assert.equal(view.files.length, 2);
  assert.equal(
    view.files.at(-1)?.original?.id,
    paid ? latest.originalFileId : undefined,
  );
  assert(!view.files[0].original, "An earlier draft was released");
  const download = () =>
    rbacModuleSubjectApi.orderWork.content({
      ...actor,
      orderId,
      artifactId: latest.originalFileId,
    });
  if (!paid) await assert.rejects(download, { status: 404 });
  else {
    assert.equal(work.resultFileId, latest.originalFileId);
    await assert.rejects(
      () =>
        rbacModuleSubjectApi.orderWork.content({
          ...actor,
          orderId,
          artifactId: work.files[0].originalFileId,
        }),
      { status: 404 },
    );
    const original = await download();
    const expected =
      downloaded ?? (await (await import("./provider")).picture(true));
    assert(
      Buffer.from(await original.arrayBuffer()).equals(expected),
      "Original differs from the accepted revision",
    );
    assert(work.paid?.transactionId && view.receipt);
    assert.equal(work.paid.invoiceId, work.resultInvoice?.id);
    const payment = await subject.modules.billing.transaction.findByIdReceipt({
      id: work.paid.transactionId,
    });
    assert.equal(payment?.state, "posted");
    const posting = payment?.walletPosting;
    assert(posting && new Decimal(posting.amount).eq(priceRub));
    assert.equal(posting.currencyId, rubId);
    assert.equal(posting.senderWalletId, buyerRubId);
    assert.equal(posting.recipientWalletId, revenueId);
  }

  const expenses =
    await ecommerce.ordersToBillingModuleTransactions.findAllocations({
      orderId,
      variants: ["work-expense"],
    });
  const agentPay = expenses.reduce((sum, expense) => {
    assert.equal(expense.currencyId, usdId);
    return sum.plus(expense.amount);
  }, new Decimal(0));
  assert(agentPay.gt(0), "No agent expenses attached to the order");
  if (!replay) {
    assert.equal(
      await balance(subject, buyerRubId, rubId),
      paid ? "0" : priceRub,
    );
    assert.equal(
      await balance(subject, revenueId, rubId),
      paid ? priceRub : "0",
    );
    assert(agentPay.eq(await balance(subject, workPayoutId, usdId)));
    assert(
      agentPay
        .plus(await balance(subject, workFundingId, usdId))
        .eq(fundingUsd),
    );
  }
  // The shop can have other orders by the time a browser run is replayed.
  const ids = expenses.map((row) => row.transactionId);
  assert.equal(new Set(ids).size, ids.length);
  const { transaction, transactionsToWallets } = subject.modules.billing;
  const [payouts, links] = await Promise.all([
    transaction.findReceipt({
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
        limit: ids.length,
      },
    }),
    transactionsToWallets.find({
      params: {
        filters: {
          and: [{ column: "transactionId", method: "inArray", value: ids }],
        },
        limit: ids.length * 2,
      },
    }),
  ]);
  for (const { transactionId, amount } of expenses) {
    const tx = payouts.find((item) => item.id === transactionId);
    assert(tx && tx.state === "posted" && tx.purpose === "agent-work-payout");
    assert.equal(tx.currencyId, usdId);
    assert(new Decimal(tx.amount).eq(amount));
    const endpoints = links.filter(
      (item) => item.transactionId === transactionId,
    );
    assert.equal(
      endpoints.find((item) => item.variant === "sender")?.walletId,
      workFundingId,
    );
    assert.equal(
      endpoints.find((item) => item.variant === "recipient")?.walletId,
      workPayoutId,
    );
  }

  return {
    agentPayUsd: agentPay.toFixed(),
    expenseIds: ids,
    resultFileId: latest.originalFileId,
    receipt: work.paid?.transactionId,
  };
}
