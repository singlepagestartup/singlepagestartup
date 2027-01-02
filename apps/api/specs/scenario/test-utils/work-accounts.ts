import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import type { SubjectServiceDependencies } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage";
export async function workAccounts(
  subject: SubjectServiceDependencies,
  storeId: string,
  ownerId: string,
) {
  const { billing, ecommerce } = subject.modules;
  const [currency] = await billing.currency.find({
    params: {
      filters: { and: [{ column: "slug", method: "eq", value: "usd" }] },
    },
  });
  if (!currency) throw new Error("USD currency fixture is required");
  const usd =
    currency.minorUnitDigits === 8
      ? currency
      : await billing.currency.update({
          id: currency.id,
          data: { minorUnitDigits: 8 },
        });
  if (!usd) throw new Error("Unable to configure the USD test fixture");
  const bank = await ecommerce.store.create({ data: { slug: randomUUID() } });
  const assignments = ecommerce.storesToBillingModuleWallets;
  const open = async (subjectId: string, currencyId = usd.id) => {
    const wallet = await billing.wallet.createWithCurrencies([currencyId]);
    await subject.module.subjectsToBillingModuleWallets.create({
      data: {
        subjectId,
        billingModuleWalletId: wallet.id,
        variant: "secondary",
      },
    });
    await assignments.assign({
      storeId: bank.id,
      walletId: wallet.id,
      role: "servicing",
    });
    return wallet.id;
  };
  const storeWallet = await open(ownerId);
  await assignments.assign({
    storeId,
    walletId: storeWallet,
    currencyId: usd.id,
    role: "revenue",
  });
  await assignments.assign({
    storeId,
    walletId: storeWallet,
    currencyId: usd.id,
    role: "work-funding",
  });
  return { open, usd, bank, storeWallet };
}

export async function employeePayoutWalletId(
  subject: SubjectServiceDependencies,
  employeeId: string,
) {
  const accounts =
    await subject.module.subjectsToBillingModuleWallets.accessible(employeeId);
  const payouts = accounts.filter((account) => account.workPayout);
  if (payouts.length !== 1)
    throw new Error("Expected one automatic employee payout account");
  return payouts[0].billingModuleWalletId;
}

export async function expectWorkPayment(
  billing: SubjectServiceDependencies["modules"]["billing"],
  transactionId: string,
  amount: string,
  currencyId: string,
) {
  const links = await billing.invoicesToTransactions.find({
    params: {
      filters: {
        and: [{ column: "transactionId", method: "eq", value: transactionId }],
      },
    },
  });
  expect(links).toHaveLength(1);
  expect(links[0].variant).toBe("payment");
  const { invoiceId } = links[0];
  const intents = await billing.paymentIntentsToInvoices.find({
    params: {
      filters: {
        and: [{ column: "invoiceId", method: "eq", value: invoiceId }],
      },
    },
  });
  expect(intents).toHaveLength(1);
  const { paymentIntentId } = intents[0];
  const [invoice, intent] = await Promise.all([
    billing.invoice.findById({ id: invoiceId }),
    billing.paymentIntent.findById({ id: paymentIntentId }),
  ]);
  expect(invoice).toMatchObject({ status: "paid", provider: "wallet" });
  expect(intent).toMatchObject({
    status: "succeeded",
    checkoutProvider: "wallet",
    checkoutCurrencyId: currencyId,
  });
  expect(new Decimal(invoice!.amount).equals(amount)).toBe(true);
  expect(new Decimal(intent!.amount).equals(amount)).toBe(true);
  return { invoiceId, paymentIntentId };
}
