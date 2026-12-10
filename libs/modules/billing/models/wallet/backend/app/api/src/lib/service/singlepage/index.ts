import { z } from "zod";
import { createService as createCurrencies } from "@sps/billing/models/currency/backend/app/api/src/lib/bootstrap";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createTransactions } from "@sps/billing/models/transaction/backend/app/api/src/lib/bootstrap";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import type {
  IModel,
  IWalletAdminOperation,
  IWalletAdminRecord,
} from "@sps/billing/models/wallet/sdk/model";
import { Repository } from "../../repository";

type WalletOperation = Awaited<
  ReturnType<ReturnType<typeof createTransactions>["listWalletOperations"]>
>["items"][number];

function walletOperation(
  record: WalletOperation,
  walletId: string,
): IWalletAdminOperation {
  const {
    id,
    createdAt,
    currencyId,
    kind,
    state,
    purpose,
    amount,
    operationType,
  } = record;
  const movements: IWalletAdminOperation["movements"] = [];
  if (operationType === "deposit" && record.recipientWalletId === walletId) {
    movements.push({
      currencyId,
      amount: record.walletPosting?.amount ?? amount,
      direction: "credit",
      counterpartyWalletId: null,
    });
  } else if (record.walletPosting) {
    for (const movement of record.walletPosting.movements) {
      if (movement.fromWalletId === walletId) {
        movements.push({
          currencyId: movement.currencyId,
          amount: movement.amount,
          direction: "debit",
          counterpartyWalletId: movement.toWalletId,
        });
      }
      if (movement.toWalletId === walletId) {
        movements.push({
          currencyId: movement.currencyId,
          amount: movement.amount,
          direction: "credit",
          counterpartyWalletId: movement.fromWalletId,
        });
      }
    }
  } else if (kind === "transfer" && state === "posted") {
    if (record.senderWalletId === walletId) {
      movements.push({
        currencyId,
        amount,
        direction: "debit",
        counterpartyWalletId: record.recipientWalletId,
      });
    }
    if (record.recipientWalletId === walletId) {
      movements.push({
        currencyId,
        amount,
        direction: "credit",
        counterpartyWalletId: record.senderWalletId,
      });
    }
  }
  return {
    id,
    createdAt: createdAt.toISOString(),
    currencyId,
    kind,
    state,
    purpose,
    amount,
    operationType,
    movements,
  };
}

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  async adminRecord(
    walletId: string,
    before?: string,
  ): Promise<IWalletAdminRecord> {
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
      transactions.listWalletOperations([walletId], { before, limit: 50 }),
    ]);
    const balanceCurrencyIds = new Set([
      ...(wallet.allowedCurrencyIds ?? []),
      ...entries.map(({ currencyId }) => currencyId),
    ]);
    const operations = history.items.map((item) =>
      walletOperation(item, walletId),
    );
    const currencyIds = new Set([
      ...balanceCurrencyIds,
      ...operations.flatMap(({ currencyId, movements }) => [
        currencyId,
        ...movements.map((movement) => movement.currencyId),
      ]),
    ]);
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
                  { column: "id", method: "inArray", value: [...currencyIds] },
                ],
              },
            },
          })
        : [],
    ]);
    return {
      wallet,
      balances: amounts,
      currencies: currencies.map(({ id, slug, title, symbol }) => ({
        id,
        slug,
        title,
        symbol,
      })),
      operations,
      nextCursor: history.nextCursor,
    };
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
