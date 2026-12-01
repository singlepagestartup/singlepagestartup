import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { currencyPrecision } from "@sps/shared-utils";
import { z } from "zod";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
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
    const balances = createBalances(this.appAssembly).repository;
    const records = createTransactions(this.appAssembly).repository;
    return withConsistencyTransaction(this.repository.db, async () => {
      const currencies = await balances.lockCurrencies(ids);
      await balances.lockWallets([walletId]);
      const funded = await balances.nonzeroCurrencies(walletId);
      const held = await records.activeWalletCurrencies(walletId);
      if (
        [...funded, ...held].some(({ currencyId }) => !ids.includes(currencyId))
      ) {
        throw new Error(
          "Conflict error. Wallet currency still has a balance or open obligation",
        );
      }
      for (const currency of currencies) {
        const digits = currencyPrecision(currency);
        await balances.checkBalancePrecision(walletId, currency.id, digits);
        await records.checkHoldPrecision(walletId, currency.id, digits);
      }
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
