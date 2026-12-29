import type { AccessServices } from "./index";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";

export class WalletRecipient {
  constructor(protected readonly subject: AccessServices) {}

  async check(walletId: string, currencyId: string) {
    const { billing, ecommerce } = this.subject.modules;
    const [wallet, links] = await Promise.all([
      billing.wallet.findById({ id: walletId }),
      ecommerce.storesToBillingModuleWallets.current({ walletId }),
    ]);
    if (!wallet) {
      throw new Error("Permission error. Recipient account is unavailable");
    }
    const now = new Date();
    const active = links.filter((link) => link.startsAt <= now && !link.endsAt);
    const serviced = active.some((link) => link.role === "servicing");
    for (const link of active) {
      if (
        link.role === "servicing" ||
        !link.currencyId ||
        (!serviced &&
          (link.role !== "bank-settlement" || link.currencyId !== currencyId))
      ) {
        continue;
      }
      const store = await ecommerce.store.findById({
        id: link.storeId,
      });
      if (store) {
        return;
      }
    }
    if (!serviced) {
      throw new Error("Permission error. Recipient account is unavailable");
    }
    const owner =
      await this.subject.module.subjectsToBillingModuleWallets.forWallet(
        walletId,
      );
    if (owner && (await this.subject.findById({ id: owner.subjectId }))) {
      await new PersonalWallet(this.subject).check(owner.subjectId, walletId);
      return;
    }
    throw new Error("Permission error. Recipient account is unavailable");
  }
}
