import { WalletSource } from "../../../../startup/billing/accounts/access/wallet-source";
import { type AccountServices } from "../../../../startup/billing/accounts/access";

export class Service {
  constructor(
    protected readonly subject: Pick<
      AccountServices,
      "module" | "modules" | "findById"
    >,
  ) {}
  async check(
    actorId: string,
    walletId: string,
    storeId: string | undefined,
    currencyId: string,
  ) {
    const rows = await new WalletSource(this.subject).check(
      actorId,
      walletId,
      storeId,
      currencyId,
    );
    return rows?.map((row) => row.id).sort()[0];
  }
}
