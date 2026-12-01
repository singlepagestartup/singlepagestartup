import { z } from "zod";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/wallet/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  async updateCurrencyPolicy(
    walletId: string,
    mode: "single" | "multi",
    currencyIds: string[],
  ) {
    const ids = z.array(z.uuid()).min(1).max(256).parse(currencyIds);
    if (
      (mode !== "single" && mode !== "multi") ||
      (mode === "single" && ids.length !== 1) ||
      new Set(ids).size !== ids.length
    ) {
      throw new Error(
        "Validation error. Choose distinct currencies for the wallet policy",
      );
    }
    const balances = createBalances(this.appAssembly);
    const records = createTransactions(this.appAssembly);
    return withConsistencyTransaction(this.repository.db, async () => {
      const { currencies } = await balances.lockAccounts([walletId], ids);
      await balances.checkPolicyBalances(walletId, currencies);
      await records.checkPolicyHolds(walletId, currencies);
      return this.update({
        id: walletId,
        data: { currencyMode: mode, allowedCurrencyIds: ids },
      });
    });
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
}
