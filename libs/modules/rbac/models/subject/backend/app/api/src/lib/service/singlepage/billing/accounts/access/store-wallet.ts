import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import type { AccessServices } from "./index";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { inIds } from "../../../ecommerce/customer-work/utils";

export class StoreWallet {
  constructor(protected readonly subject: AccessServices) {}

  async read(storeId: string, walletId?: string, currencyId?: string) {
    return this.forStores([storeId], walletId, currencyId);
  }
  async forStores(storeIds: string[], walletId?: string, currencyId?: string) {
    const { assignments } = await this.withCurrencies(
      storeIds,
      walletId,
      currencyId,
    );
    return assignments;
  }

  async withCurrencies(
    storeIds: string[],
    walletId?: string,
    currencyId?: string,
  ) {
    if (!storeIds.length) {
      return {
        assignments: [],
        currenciesByWallet: new Map<string, string[]>(),
        currenciesById: new Map<string, Currency>(),
      };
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
      return {
        assignments: [],
        currenciesByWallet: new Map<string, string[]>(),
        currenciesById: new Map<string, Currency>(),
      };
    }
    const walletIds = [...new Set(settlements.map((row) => row.walletId))];
    const { billing } = this.subject.modules;
    const currenciesByWallet =
      await billing.walletsToCurrencies.currencyIdsByWallet(walletIds);
    const ids = [...new Set([...currenciesByWallet.values()].flat())];
    const currencies = ids.length
      ? await billing.currency.find(inIds("id", ids))
      : [];
    const currenciesById = new Map(currencies.map((row) => [row.id, row]));
    const assignments = settlements.filter(
      (row) =>
        row.currencyId &&
        currenciesById.has(row.currencyId) &&
        currenciesByWallet.get(row.walletId)?.includes(row.currencyId),
    );
    return { assignments, currenciesByWallet, currenciesById };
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
