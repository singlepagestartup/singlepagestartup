import type { IModel as Wallet } from "@sps/billing/models/wallet/sdk/model";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import Decimal from "decimal.js";
import { inject, injectable } from "inversify";
import {
  CRUDService,
  DI,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: IModel,
  ) {
    if (Number(record.amount) !== 0) {
      throw new Error(
        "Conflict error. A wallet balance must be zero before removal",
      );
    }
  }

  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }
  async lockAccounts(walletIds: string[], currencyIds: string[]) {
    const currencies = await this.repository.lockCurrencies(currencyIds);
    const wallets = await this.repository.lockWallets(walletIds);
    return { wallets, currencies };
  }

  async checkPolicyBalances(
    walletId: string,
    currencies: Pick<Currency, "id" | "slug" | "minorUnitDigits">[],
  ) {
    const permitted = new Set(currencies.map(({ id }) => id));
    const funded = await this.repository.nonzeroCurrencies(walletId);
    if (funded.some(({ currencyId }) => !permitted.has(currencyId))) {
      throw new Error(
        "Conflict error. Wallet currency still has a balance or open obligation",
      );
    }
    for (const currency of currencies) {
      await this.checkBalancePrecision(
        currency.id,
        currencyPrecision(currency),
        walletId,
      );
    }
  }

  async checkBalancePrecision(
    currencyId: string,
    digits: number,
    walletId?: string,
  ) {
    if ((await this.repository.balanceDigits(currencyId, walletId)) > digits) {
      throw new Error(
        "Conflict error. Existing wallet balance exceeds currency precision",
      );
    }
  }

  protected assertWalletCurrency(wallet: Wallet, currencyId: string) {
    if (
      wallet.currencyMode &&
      !wallet.allowedCurrencyIds?.includes(currencyId)
    ) {
      throw new Error(
        "Validation error. Wallet does not support this currency",
      );
    }
  }

  async checkWorkCurrency(
    walletIds: string[],
    currencyId: string,
    amounts: string[],
    acceptedPrecision?: number,
  ) {
    const {
      currencies: [currency],
      wallets,
    } = await this.lockAccounts(walletIds, [currencyId]);
    for (const wallet of wallets) {
      this.assertWalletCurrency(wallet, currencyId);
    }
    const configured = wallets.some((wallet) => wallet.currencyMode);
    const digits = configured ? currencyPrecision(currency) : 12;
    if (acceptedPrecision !== undefined && acceptedPrecision !== digits) {
      throw new Error(
        "Conflict error. Work currency precision changed before reservation",
      );
    }
    if (amounts.some((amount) => new Decimal(amount).dp() > digits)) {
      throw new Error("Validation error. Amount exceeds currency precision");
    }
  }

  total(walletId: string, currencyId: string) {
    return this.repository.total(walletId, currencyId);
  }

  applyDelta(walletId: string, currencyId: string, delta: string) {
    return withConsistencyTransaction(this.repository.db, async () => {
      const {
        wallets: [wallet],
        currencies: [currency],
      } = await this.lockAccounts([walletId], [currencyId]);
      if (wallet.currencyMode) {
        this.assertWalletCurrency(wallet, currencyId);
        if (new Decimal(delta).dp() > currencyPrecision(currency)) {
          throw new Error(
            "Validation error. Amount exceeds currency precision",
          );
        }
      }
      return this.repository.applyDelta(walletId, currencyId, delta);
    });
  }
}
