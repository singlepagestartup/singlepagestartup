import type { AccessServices } from "./index";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";

interface ISourceWallet {
  walletId: string;
  storeId?: string;
  currencyId?: string;
}

export class AvailableWallets {
  constructor(protected readonly subject: AccessServices) {}

  async read(
    actorId: string,
    eligible?: (wallet: ISourceWallet) => Promise<boolean>,
  ) {
    const [personal, stores] = await Promise.all([
      new PersonalWallet(this.subject).read(actorId),
      new StoreOwner(this.subject).read(actorId),
    ]);
    const options: ISourceWallet[] = personal.map((owner) => ({
      walletId: owner.billingModuleWalletId,
    }));
    const assignments = await new StoreWallet(this.subject).forStores(
      stores.map((store) => store.id),
    );
    for (const { walletId, storeId, currencyId } of assignments) {
      if (currencyId) {
        options.push({ walletId, storeId, currencyId });
      }
    }
    const result: ISourceWallet[] = [];
    const known = new Set<string>();
    for (const option of options) {
      const key = option.walletId + ":" + option.currencyId;
      if (known.has(key) || (eligible && !(await eligible(option)))) {
        continue;
      }
      result.push(option);
      known.add(key);
    }
    return result;
  }
}
