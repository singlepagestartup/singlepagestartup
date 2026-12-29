import type { AccessServices } from "./index";
import { inIds } from "../../../ecommerce/customer-work/utils";

export class PersonalWallet {
  constructor(protected readonly subject: AccessServices) {}

  async read(actorId: string) {
    const links =
      await this.subject.module.subjectsToBillingModuleWallets.accessible(
        actorId,
      );
    if (!links.length) {
      return [];
    }
    const ids = links.map((row) => row.billingModuleWalletId);
    const assignments =
      this.subject.modules.ecommerce.storesToBillingModuleWallets;
    const filter = inIds("walletId", ids);
    const [active, archived, wallets] = await Promise.all([
      assignments.find(filter),
      assignments.find({ params: { ...filter.params, deleted: "only" } }),
      this.subject.modules.billing.wallet.find(inIds("id", ids)),
    ]);
    // A legacy creator link must stay excluded after the settlement ends.
    const settlementIds = new Set(
      [...active, ...archived]
        .filter((row) => row.variant !== "servicing")
        .map((row) => row.walletId),
    );
    const personal = new Set(
      wallets.filter((row) => !settlementIds.has(row.id)).map((row) => row.id),
    );
    return links.filter((row) => personal.has(row.billingModuleWalletId));
  }

  async check(actorId: string, walletId: string) {
    const row = (await this.read(actorId)).find(
      (owner) => owner.billingModuleWalletId === walletId,
    );
    if (!row) {
      throw new Error("Permission error. Personal wallet unavailable");
    }
    return row;
  }
}
