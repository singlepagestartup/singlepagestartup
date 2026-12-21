import { z } from "zod";
import { createService as createCurrencies } from "@sps/billing/models/currency/backend/app/api/src/lib/bootstrap";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencyTransaction,
  withConsistencySnapshot,
} from "@sps/shared-backend-api";
import type {
  IModel,
  IWalletPopulate,
} from "@sps/billing/models/wallet/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  async findByIdPopulate(
    walletId: string,
    before?: string,
  ): Promise<IWalletPopulate> {
    return withConsistencySnapshot(async () => {
      const wallet = await this.findById({ id: walletId });
      if (!wallet) {
        throw new Error("Not Found error. Wallet not found");
      }
      const balances = createBalances(this.appAssembly);
      const transactions = createTransactions(this.appAssembly);
      const [entries, history] = await Promise.all([
        balances.find({
          params: {
            filters: {
              and: [{ column: "walletId", method: "eq", value: walletId }],
            },
          },
        }),
        transactions.listWalletOperationsPopulate(walletId, {
          before,
          limit: 50,
        }),
      ]);
      const balanceCurrencyIds = new Set([
        ...(wallet.allowedCurrencyIds ?? []),
        ...entries.map(({ currencyId }) => currencyId),
      ]);
      const currencyIds = new Set(balanceCurrencyIds);
      for (const operation of history.items) {
        if (operation.currencyId) {
          currencyIds.add(operation.currencyId);
        }
        for (const movement of operation.movements) {
          currencyIds.add(movement.currencyId);
        }
      }
      const [amounts, currencies] = await Promise.all([
        Promise.all(
          [...balanceCurrencyIds].map(async (currencyId) => {
            const balance = await transactions.availableBalance(
              walletId,
              currencyId,
            );
            return { currencyId, ...balance };
          }),
        ),
        currencyIds.size
          ? createCurrencies(this.appAssembly).find({
              params: {
                filters: {
                  and: [
                    {
                      column: "id",
                      method: "inArray",
                      value: [...currencyIds],
                    },
                  ],
                },
              },
            })
          : [],
      ]);
      return {
        wallet: {
          id: wallet.id,
          variant: wallet.variant,
          createdAt: wallet.createdAt,
          updatedAt: wallet.updatedAt,
          currencyMode: wallet.currencyMode,
          allowedCurrencyIds: wallet.allowedCurrencyIds,
        },
        balances: amounts,
        walletsToCurrencies: entries.map(
          ({ id, walletId, currencyId, variant, amount, orderIndex }) => ({
            id,
            walletId,
            currencyId,
            variant,
            amount,
            orderIndex,
          }),
        ),
        currencies: currencies.map(
          ({ id, slug, title, symbol, minorUnitDigits }) => ({
            id,
            slug,
            title,
            symbol,
            minorUnitDigits,
          }),
        ),
        operations: history.items,
        nextCursor: history.nextCursor,
      };
    });
  }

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
