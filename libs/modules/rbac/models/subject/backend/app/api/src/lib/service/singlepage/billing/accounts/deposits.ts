import type { SubjectServiceDependencies } from "../../index";
import type { IOfferQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

type Dependencies = SubjectServiceDependencies;

export class DepositWallets {
  constructor(
    readonly owners: Dependencies["module"]["subjectsToBillingModuleWallets"],
    readonly billing: Dependencies["modules"]["billing"],
    readonly assignments: Dependencies["modules"]["ecommerce"]["storesToBillingModuleWallets"],
  ) {}

  async eligible(subjectId: string, storeId: string, currencyId: string) {
    const owners = await this.owners.accessible(subjectId);
    const ids = owners
      .filter((owner) => !owner.workPayout)
      .map((owner) => owner.billingModuleWalletId);
    if (!ids.length) {
      return [];
    }
    const [wallets, assignments] = await Promise.all([
      this.billing.wallet.find({
        params: {
          filters: { and: [{ column: "id", method: "inArray", value: ids }] },
        },
      }),
      this.assignments.current({ walletIds: ids }),
    ]);
    const accounts = new Set(
      assignments
        .filter((a) => a.role === "servicing" && a.storeId === storeId)
        .map((a) => a.walletId),
    );
    const settlementAccounts = new Set(
      assignments.filter((a) => a.role !== "servicing").map((a) => a.walletId),
    );
    return wallets
      .filter(
        (wallet) =>
          accounts.has(wallet.id) &&
          !settlementAccounts.has(wallet.id) &&
          wallet.allowedCurrencyIds?.includes(currencyId),
      )
      .map((wallet) => ({
        id: wallet.id,
        title:
          owners.find((owner) => owner.billingModuleWalletId === wallet.id)
            ?.title || wallet.id,
      }));
  }

  async select(subjectId: string, quote: IOfferQuote, requested?: string) {
    const wallets = await this.eligible(
      subjectId,
      quote.storeId,
      quote.currencyId,
    );
    const chosen = requested
      ? wallets.filter((wallet) => wallet.id === requested)
      : wallets;
    if (chosen.length !== 1) {
      throw new Error(
        "Validation error. Select an eligible wallet serviced by the deposit bank",
      );
    }
    return chosen[0].id;
  }
}
