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
  IModelPopulate,
  IWalletStatement,
} from "@sps/billing/models/wallet/sdk/model";
import { Repository } from "../../repository";

interface IWalletPageProps {
  id: string;
  before?: string;
}

@injectable()
export class Service extends CRUDService<IModel> {
  protected override async beforeLifecycleChange(
    action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (action === "restore") {
      return;
    }
    await createTransactions(this.appAssembly).assertUnusedAccount(
      "walletId",
      record.id,
    );
  }

  declare repository: Repository;

  async findByIdPopulate({
    id: walletId,
    before,
  }: IWalletPageProps): Promise<IModelPopulate> {
    return withConsistencySnapshot(async () => {
      const { wallet, entries, currencyIds } =
        await this.findWalletCurrencies(walletId);
      const [currencies, page] = await Promise.all([
        this.findCurrencies(currencyIds),
        createTransactions(this.appAssembly).listWalletTransactionsPopulate(
          walletId,
          { before, limit: 50 },
        ),
      ]);
      return {
        ...wallet,
        walletsToCurrencies: entries,
        currencies,
        transactions: page.items,
        nextCursor: page.nextCursor,
      };
    });
  }

  async findByIdStatement({
    id: walletId,
    before,
  }: IWalletPageProps): Promise<IWalletStatement> {
    return withConsistencySnapshot(async () => {
      const transactions = createTransactions(this.appAssembly);
      const { wallet, currencyIds: balanceCurrencyIds } =
        await this.findWalletCurrencies(walletId);
      const history = await transactions.listWalletHistory(walletId, {
        before,
        limit: 50,
      });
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
        this.findCurrencies(currencyIds),
      ]);
      return {
        wallet,
        balances: amounts,
        currencies,
        operations: history.items,
        nextCursor: history.nextCursor,
      };
    });
  }

  private async findWalletCurrencies(walletId: string) {
    const wallet = await this.findById({ id: walletId });
    if (!wallet) {
      throw new Error("Not Found error. Wallet not found");
    }
    const entries = await createBalances(this.appAssembly).find({
      params: {
        filters: {
          and: [{ column: "walletId", method: "eq", value: walletId }],
        },
      },
    });
    const currencyIds = new Set(entries.map(({ currencyId }) => currencyId));
    return { wallet, entries, currencyIds };
  }

  private async findCurrencies(currencyIds: Set<string>) {
    if (!currencyIds.size) {
      return [];
    }
    return createCurrencies(this.appAssembly).find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: [...currencyIds] }],
        },
      },
    });
  }

  private checkWritableFields(data: Record<string, unknown>) {
    if (Object.hasOwn(data, "allowNegativeBalance")) {
      throw new Error(
        "Permission error. Use the wallet negative balance policy action",
      );
    }
  }

  protected override insert(data: Record<string, unknown>) {
    this.checkWritableFields(data);
    return super.insert(data);
  }

  override async update(props: { id: string; data: Partial<IModel> }) {
    this.checkWritableFields(props.data);
    return super.update(props);
  }

  async updateNegativeBalancePolicy(
    walletId: string,
    allowNegativeBalance: boolean,
  ) {
    const wallet = await this.repository.updateNegativeBalancePolicy(
      walletId,
      z.boolean().parse(allowNegativeBalance),
    );
    if (!wallet) throw new Error("Not Found error. Wallet not found");
    return wallet;
  }

  async createWithCurrencies(currencyIds: string[]) {
    return withConsistencyTransaction(this.repository.db, async () => {
      const wallet = await this.create({ data: { variant: "default" } });
      await this.updateCurrencyPolicy(wallet.id, currencyIds);
      return wallet;
    });
  }

  async updateCurrencyPolicy(walletId: string, currencyIds: string[]) {
    const ids = z
      .array(z.uuid().toLowerCase())
      .min(1)
      .max(256)
      .parse(currencyIds);
    if (new Set(ids).size !== ids.length) {
      throw new Error("Validation error. Choose distinct wallet currencies");
    }
    const balances = createBalances(this.appAssembly);
    const records = createTransactions(this.appAssembly);
    return withConsistencyTransaction(this.repository.db, async () => {
      const { wallets, currencies } = await balances.lockAccounts(
        [walletId],
        ids,
      );
      await balances.checkPolicyBalances(walletId, currencies);
      await records.checkPolicyHolds(walletId, currencies);
      await balances.syncCurrencies(walletId, ids);
      return wallets[0];
    });
  }

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
}
