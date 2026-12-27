import type { AccessServices } from "./index";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";

export class WalletSource {
  constructor(protected readonly subject: AccessServices) {}

  async check(
    actorId: string,
    walletId: string,
    storeId?: string,
    currencyId?: string,
  ) {
    if (storeId) {
      return new StoreWallet(this.subject).check(
        actorId,
        storeId,
        walletId,
        currencyId,
      );
    }
    await new PersonalWallet(this.subject).check(actorId, walletId);
    return undefined;
  }
}
