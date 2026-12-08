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
    const wallet = await billing.wallet.create({
      data: { currencyMode: "single", allowedCurrencyIds: [currencyId] },
    });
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
