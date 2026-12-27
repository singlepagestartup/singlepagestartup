import type { AccessServices } from "./index";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { inIds } from "../../../ecommerce/customer-work/utils";

export class StoreWallet {
  constructor(protected readonly subject: AccessServices) {}

  async read(storeId: string, walletId?: string, currencyId?: string) {
    return this.forStores([storeId], walletId, currencyId);
  }
  async forStores(storeIds: string[], walletId?: string, currencyId?: string) {
    if (!storeIds.length) {
      return [];
    }
    const scope =
      storeIds.length === 1 ? { storeId: storeIds[0] } : { storeIds };
    const rows =
      await this.subject.modules.ecommerce.storesToBillingModuleWallets.current(
        { ...scope, walletId, currencyId },
      );
    const allowedStores = new Set(storeIds);
    const now = new Date();
    const settlements = rows.filter(
      (row) =>
        row.role !== "servicing" &&
        allowedStores.has(row.storeId) &&
        row.startsAt <= now &&
        !row.endsAt &&
        row.currencyId,
    );
    if (!settlements.length) {
      return [];
    }
    const [wallets, currencies] = await Promise.all([
      this.subject.modules.billing.wallet.find(
        inIds(
          "id",
          settlements.map((row) => row.walletId),
        ),
      ),
      this.subject.modules.billing.currency.find(
        inIds(
          "id",
          settlements.flatMap((row) => row.currencyId ?? []),
        ),
      ),
    ]);
    const active = new Map(wallets.map((row) => [row.id, row]));
    const supported = new Set(currencies.map((row) => row.id));
    return settlements.filter(
      (row) =>
        row.currencyId &&
        supported.has(row.currencyId) &&
        active.get(row.walletId)?.allowedCurrencyIds?.includes(row.currencyId),
    );
  }

  async check(
    actorId: string,
    storeId: string,
    walletId: string,
    currencyId?: string,
  ) {
    await new StoreOwner(this.subject).check(actorId, storeId);
    const rows = await this.read(storeId, walletId, currencyId);
    if (!rows.length) {
      throw new Error("Permission error. Store wallet unavailable");
    }
    return rows;
  }
}
