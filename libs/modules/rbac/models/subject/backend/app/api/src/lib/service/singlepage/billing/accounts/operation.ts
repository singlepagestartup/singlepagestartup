import { AccountOverview } from "../../../startup/billing/accounts/overview";
import { WalletSource } from "../../../startup/billing/accounts/access/wallet-source";
import { type AccountServices } from "../../../startup/billing/accounts/access";
import { Service as WalletLocks } from "../../../startup/billing/accounts/orders/wallet-locks";

export interface IWalletScope {
  walletId: string;
  storeId?: string;
}

export abstract class AccountOperation {
  constructor(protected readonly subject: AccountServices) {}
  protected get overview() {
    return new AccountOverview(this.subject);
  }
  protected get assignments() {
    return this.subject.modules.ecommerce.storesToBillingModuleWallets;
  }
  protected get bank() {
    return this.subject.modules.ecommerce.storesToProducts.bank;
  }
  protected lock<T>(
    actorId: string,
    walletIds: string[],
    storeIds: string[],
    run: () => Promise<T>,
  ) {
    return new WalletLocks(this.subject).withLocks(
      { actorId, walletIds, storeIds },
      run,
    );
  }
  protected async check(actorId: string, { walletId, storeId }: IWalletScope) {
    return new WalletSource(this.subject).check(actorId, walletId, storeId);
  }
}
