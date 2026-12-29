import { inIds } from "../../ecommerce/customer-work/utils";
import type { SubjectServiceDependencies } from "../../index";
import type { IOfferQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

type Dependencies = SubjectServiceDependencies;

export class DepositWallets {
  constructor(
    readonly owners: Dependencies["module"]["subjectsToBillingModuleWallets"],
    readonly billing: Dependencies["modules"]["billing"],
    readonly assignments: Dependencies["modules"]["ecommerce"]["storesToBillingModuleWallets"],
  ) {}

  private async settlements(ids: string[]) {
    const filter = {
      params: {
        filters: {
          and: [{ column: "walletId", method: "inArray" as const, value: ids }],
        },
      },
    };
    const [history, archived] = await Promise.all([
      this.assignments.find(filter),
      this.assignments.find({ params: { ...filter.params, deleted: "only" } }),
    ]);
    return new Set(
      [...history, ...archived]
        .filter((a) => a.variant !== "servicing")
        .map((a) => a.walletId),
    );
  }

  async accepts(actorId: string, walletId: string) {
    const owner = await this.owners.forWallet(walletId);
    if (owner?.subjectId !== actorId || owner.workPayout) {
      return false;
    }
    const settlements = await this.settlements([walletId]);
    return !settlements.has(walletId);
  }

  async eligible(subjectId: string, storeId: string) {
    const owners = await this.owners.accessible(subjectId);
    const personal = owners.filter((owner) => !owner.workPayout);
    const ids = personal.map((owner) => owner.billingModuleWalletId);
    if (!ids.length) {
      return [];
    }
    const [wallets, assignments, settlementAccounts] = await Promise.all([
      this.billing.wallet.find(inIds("id", ids)),
      this.assignments.current({ walletIds: ids }),
      this.settlements(ids),
    ]);
    const active = new Set(wallets.map((row) => row.id));
    const now = new Date();
    const accounts = new Set(
      assignments
        .filter(
          (a) =>
            a.role === "servicing" &&
            a.storeId === storeId &&
            a.startsAt <= now &&
            !a.endsAt,
        )
        .map((a) => a.walletId),
    );
    return personal
      .filter(
        ({ billingModuleWalletId }) =>
          accounts.has(billingModuleWalletId) &&
          !settlementAccounts.has(billingModuleWalletId) &&
          active.has(billingModuleWalletId),
      )
      .map(({ billingModuleWalletId, title, variant }) => ({
        id: billingModuleWalletId,
        title: title || (variant === "default" ? "Основной счёт" : "Счёт"),
      }));
  }

  async select(subjectId: string, quote: IOfferQuote, requested?: string) {
    const wallets = await this.eligible(subjectId, quote.storeId);
    const chosen = wallets.find((wallet) => wallet.id === requested);
    if (!chosen) {
      throw new Error(
        "Validation error. Select an eligible wallet serviced by the deposit bank",
      );
    }
    return chosen.id;
  }
}
