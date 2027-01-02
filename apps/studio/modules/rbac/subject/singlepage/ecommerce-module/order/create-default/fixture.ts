import { banks, initialWallets } from "../../../../../../billing/wallet";
import { depositOverview } from "../../../../../../ecommerce/product";
import type { Provider } from "../../../me/ecommerce-module/product/checkout-default/interface";

// Project the same personal accounts shown in the funded wallet story.
// The bank is the store on the offer and the servicing assignment.
const placements = [
  { id: "offer-north", storeId: "a", currencies: ["RUB", "USD"] },
  { id: "offer-south", storeId: "b", currencies: ["RUB"] },
];
export const offers = placements.map((link) => ({
  ...link,
  productId: depositOverview.product.id,
  store: banks.find((bank) => bank.id === link.storeId)!,
}));
export const providers: Record<string, readonly Provider[]> = {
  RUB: ["cloudpayments", "paykeeper"],
  USD: ["stripe", "cloudpayments"],
};
export function depositAccounts(en: boolean, longValues?: boolean) {
  return initialWallets(en, false, longValues)
    .filter((wallet) => wallet.bank)
    .map((wallet) => ({
      wallet,
      ownershipId: "subject-wallet-" + wallet.id,
      servicing: {
        id: "servicing-" + wallet.id,
        storeId: wallet.bank,
        role: "servicing",
      },
      currencies: wallet.balances.map((balance) => ({
        ...balance,
        id: "balance-" + wallet.id + "-" + balance.code,
      })),
    }));
}
