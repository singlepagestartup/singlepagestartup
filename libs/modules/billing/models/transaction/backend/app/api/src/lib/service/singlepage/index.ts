import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import { createService as createBalances } from "@sps/billing/relations/wallets-to-currencies/backend/app/api/src/lib/bootstrap";
import { createService as createParties } from "@sps/billing/relations/transactions-to-wallets/backend/app/api/src/lib/bootstrap";
import type {
  IWalletPosting,
  IWalletOperationType,
} from "@sps/billing/models/transaction/sdk/model";
import { currencyPrecision } from "@sps/shared-utils";
import { WalletPosting } from "./wallet-posting";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import { Repository } from "../../repository";

@injectable()
export class Service extends CRUDService<IModel> {
  declare repository: Repository;

  constructor(@inject(DI.IRepository) repository: Repository) {
    super(repository);
  }

  protected get walletPostingService() {
    return new WalletPosting(
      this,
      createBalances(this.appAssembly),
      createParties(this.appAssembly),
    );
  }
  creditExternal(input: {
    walletId: string;
    currencyId: string;
    amount: string;
    operationKey: string;
    purpose: string;
  }) {
    return this.walletPostingService.creditExternal(input);
  }

  postWalletOperation(input: IWalletPosting) {
    return this.walletPostingService.post(input);
  }
  walletOperationByKey(
    senderWalletId: string,
    kind: IWalletOperationType,
    key: string,
  ) {
    return this.repository.walletOperationByKey(senderWalletId, kind, key);
  }
  availableBalance(walletId: string, currencyId: string) {
    return this.walletPostingService.availableBalance(walletId, currencyId);
  }
  listWalletOperations(
    walletIds: string[],
    params?: { before?: string; limit?: number },
  ) {
    return this.repository.listWalletOperations(walletIds, params);
  }

  async checkPolicyHolds(
    walletId: string,
    currencies: Pick<Currency, "id" | "slug" | "minorUnitDigits">[],
  ) {
    const permitted = new Set(currencies.map(({ id }) => id));
    const held = await this.repository.activeWalletCurrencies(walletId);
    if (held.some(({ currencyId }) => !permitted.has(currencyId))) {
      throw new Error(
        "Conflict error. Wallet currency still has a balance or open obligation",
      );
    }
    for (const currency of currencies) {
      await this.repository.checkHoldPrecision(
        walletId,
        currency.id,
        currencyPrecision(currency),
      );
    }
  }

  obligations(walletId: string, currencyId: string) {
    return this.repository.obligations(walletId, currencyId);
  }
}
