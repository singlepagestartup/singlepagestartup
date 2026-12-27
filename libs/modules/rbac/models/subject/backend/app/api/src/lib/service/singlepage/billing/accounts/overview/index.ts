import { orderCheckoutProviders } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import {
  currencyPrecision,
  type IModel as Currency,
} from "@sps/billing/models/currency/sdk/model";
import type {
  IWalletOverview,
  IAccountWallet,
  IAccountOffer,
  IWalletResults,
  IStoreSettlementWallet,
  TStoreSettlementWalletRole,
} from "@sps/rbac/models/subject/sdk/model";
import { PersonalWallet } from "../../../../startup/billing/accounts/access/personal-wallet";
import { StoreOwner } from "../../../../startup/billing/accounts/access/store-owner";
import { StoreWallet } from "../../../../startup/billing/accounts/access/store-wallet";
import { type AccountServices } from "../../../../startup/billing/accounts/access";
import { inIds } from "../../../ecommerce/customer-work/utils";

import { AccountHistory } from "../../../../startup/billing/accounts/overview/history";
import { WalletActions } from "../../../../startup/billing/accounts/overview/actions";
export class AccountOverview {
  constructor(protected readonly subject: AccountServices) {}
  protected get ecommerce() {
    return this.subject.modules.ecommerce;
  }

  currency(row: Currency) {
    return {
      id: row.id,
      code: row.slug.toUpperCase(),
      title: row.title,
      precision: currencyPrecision(row),
    };
  }
  async offers(
    versions: Awaited<
      ReturnType<
        AccountServices["modules"]["ecommerce"]["storesToProducts"]["bank"]["history"]
      >
    >,
  ): Promise<IAccountOffer[]> {
    const ids = new Set(versions.map((row) => row.storeId));
    const stores = ids.size
      ? await this.ecommerce.store.find(inIds("id", ids))
      : [];
    const names = new Map(
      stores.map((s) => [
        s.id,
        s.title?.ru || s.title?.en || s.adminTitle || s.slug,
      ]),
    );
    return versions.map((v) => ({
      id: v.offerId,
      sku: v.sku,
      fees: v.fees,
      quoteSeconds: v.quoteSeconds,
      validUntil: v.validUntil?.toISOString() ?? null,
      storeId: v.storeId,
      storeTitle: names.get(v.storeId) || v.storeId,
      versionId: v.id,
      baseCurrencyId: v.baseCurrencyId,
      quoteCurrencyId: v.quoteCurrencyId,
      bid: v.bid,
      ask: v.ask,
      startsAt: v.startsAt.toISOString(),
      endsAt: v.endsAt?.toISOString() ?? null,
    }));
  }
  private async servicingBanks() {
    const ids = await this.ecommerce.storesToProducts.bank.servicingStoreIds();
    if (!ids.length) {
      return [];
    }
    const stores = await this.ecommerce.store.find(inIds("id", ids));
    return stores
      .map((store) => ({
        id: store.id,
        title: store.title?.ru || store.title?.en || store.slug,
      }))
      .sort(
        (a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
      );
  }
  async servicingBank(walletId: string) {
    const [assignment] =
      await this.ecommerce.storesToBillingModuleWallets.current({
        walletId,
        role: "servicing",
      });
    if (!assignment) {
      return null;
    }
    const store = await this.ecommerce.store.findById({
      id: assignment.storeId,
    });
    if (!store) {
      return null;
    }
    return {
      id: store.id,
      assignmentId: assignment.id,
      title:
        store.title?.ru || store.title?.en || store.adminTitle || store.slug,
    };
  }

  async storeAccounts(
    storeId: string,
  ): Promise<IWalletResults["storeAccounts"]> {
    const assignments = this.ecommerce.storesToBillingModuleWallets;
    const current = await new StoreWallet(this.subject).read(storeId);
    const walletIds = [
      ...new Set(
        current
          .filter(({ role }) => role === "revenue")
          .map(({ walletId }) => walletId),
      ),
    ];
    const revenue = walletIds.length
      ? await assignments.current({ walletIds, role: "revenue" })
      : [];
    const shared = new Set(
      revenue
        .filter((row) => row.storeId !== storeId)
        .map(({ walletId }) => walletId),
    );
    return current.map(({ id, walletId, role, currencyId }) => ({
      id,
      storeId,
      walletId,
      role,
      currencyId,
      ...(role === "revenue" ? { sharedRevenue: shared.has(walletId) } : {}),
    }));
  }

  async storeWallets(
    actorId: string,
    storeId: string,
    walletId?: string,
  ): Promise<IStoreSettlementWallet[]> {
    const { billing } = this.subject.modules;
    const stores = await new StoreOwner(this.subject).read(actorId);
    const store = stores.find((row) => row.id === storeId);
    if (!store) {
      throw new Error("Permission error. Store ownership required");
    }
    const assignments = await new StoreWallet(this.subject).read(
      storeId,
      walletId,
    );
    const title =
      store.title?.ru || store.title?.en || store.adminTitle || store.slug;
    const wallets = new Map<
      string,
      Map<string, Set<TStoreSettlementWalletRole>>
    >();
    for (const { walletId, currencyId, role } of assignments) {
      if (!currencyId || role === "servicing") {
        continue;
      }
      const byCurrency =
        wallets.get(walletId) ??
        new Map<string, Set<TStoreSettlementWalletRole>>();
      const currencyRoles =
        byCurrency.get(currencyId) ?? new Set<TStoreSettlementWalletRole>();
      currencyRoles.add(role);
      byCurrency.set(currencyId, currencyRoles);
      wallets.set(walletId, byCurrency);
    }
    if (!wallets.size) {
      return [];
    }
    const currencyIds = [...wallets.values()].flatMap((wallet) => [
      ...wallet.keys(),
    ]);
    const [currencies, accounts] = await Promise.all([
      billing.currency.find(inIds("id", currencyIds)),
      billing.wallet.find(inIds("id", wallets.keys())),
    ]);
    const currenciesById = new Map(
      currencies.map((row) => [row.id, this.currency(row)]),
    );
    const accountsById = new Map(
      accounts.map((account) => [account.id, account]),
    );
    const result: IStoreSettlementWallet[] = await Promise.all(
      [...wallets].map(async ([id, byCurrency]) => {
        const account = accountsById.get(id);
        const [bank, balances] = await Promise.all([
          this.servicingBank(id),
          Promise.all(
            [...byCurrency].map(async ([currencyId, currencyRoles]) => {
              const currency = currenciesById.get(currencyId);
              if (!currency) {
                throw new Error(
                  "Conflict error. Settlement currency is unavailable",
                );
              }
              const amounts = await billing.transaction.availableBalance(
                id,
                currencyId,
              );
              return {
                currencyId,
                code: currency.code,
                precision: currency.precision,
                roles: [...currencyRoles],
                acceptsTransfers: Boolean(
                  account?.currencyMode &&
                  account.allowedCurrencyIds?.includes(currencyId),
                ),
                ...amounts,
              };
            }),
          ),
        ]);
        return {
          id,
          title: title + " · " + balances.map((row) => row.code).join(", "),
          bank,
          actions: [],
          storeId,
          primary: false,
          mode: account?.currencyMode ?? null,
          allowedCurrencyIds: [...byCurrency.keys()],
          balances,
        };
      }),
    );
    await new WalletActions(this.subject).populate(
      actorId,
      result,
      stores.map((row) => row.id),
      assignments,
    );
    return result;
  }

  preferredPersonalWallet(
    wallets: IWalletOverview["wallets"],
    currencies: IWalletOverview["currencies"],
  ) {
    const personal = wallets.filter((wallet) => !wallet.storeId);
    const rub = currencies.find((c) => c.code === "RUB")?.id;
    const usd = currencies.find((c) => c.code === "USD")?.id;
    const accepts = (wallet: IAccountWallet, id?: string) =>
      Boolean(id && wallet.allowedCurrencyIds?.includes(id));
    const bankWallets = personal.filter(
      (wallet) => wallet.bank && (accepts(wallet, rub) || accepts(wallet, usd)),
    );
    return (
      bankWallets.find(
        (wallet) => accepts(wallet, rub) && accepts(wallet, usd),
      ) ??
      bankWallets.find((wallet) => accepts(wallet, rub)) ??
      bankWallets[0] ??
      personal.find((wallet) => accepts(wallet, rub) || accepts(wallet, usd)) ??
      personal.find((wallet) =>
        wallet.balances.some((balance) =>
          currencies.some(
            (currency) =>
              currency.id === balance.currencyId && currency.code !== "TOKEN",
          ),
        ),
      )
    );
  }

  async read(actorId: string, walletId?: string): Promise<IWalletOverview> {
    const billing = this.subject.modules.billing;
    const [owners, stores] = await Promise.all([
      new PersonalWallet(this.subject).read(actorId),
      new StoreOwner(this.subject).read(actorId),
    ]);
    const ownerships = owners.filter(
      (row) => !walletId || row.billingModuleWalletId === walletId,
    );
    const ownedIds = new Set(ownerships.map((x) => x.billingModuleWalletId));
    const [currencies, accounts, balanceRows, servicingBanks] =
      await Promise.all([
        billing.currency.find(),
        ownedIds.size ? billing.wallet.find(inIds("id", ownedIds)) : [],
        ownedIds.size
          ? billing.walletsToCurrencies.find(inIds("walletId", ownedIds))
          : [],

        this.servicingBanks(),
      ]);
    const visibleCurrencies = currencies.map((c) => this.currency(c));
    const byId = new Map(accounts.map((x) => [x.id, x] as const));
    const memberships = await Promise.all(
      ownerships.map(async (owner) => {
        const id = owner.billingModuleWalletId,
          wallet = byId.get(id);
        if (!wallet)
          throw new Error("Conflict error. Wallet ownership is incomplete");
        const bank = await this.servicingBank(id);
        const versions = bank
          ? await this.ecommerce.storesToProducts.bank.available({
              walletId: id,
            })
          : [];
        const currencyIds = new Set([
          ...(wallet.allowedCurrencyIds ?? []),
          ...balanceRows
            .filter((b) => b.walletId === id)
            .map((b) => b.currencyId),
        ]);
        const balances = await Promise.all(
          [...currencyIds].map(async (currencyId) => ({
            currencyId,
            ...(await billing.transaction.availableBalance(id, currencyId)),
          })),
        );
        return {
          wallet: {
            id,
            title:
              owner.title ||
              (owner.variant === "default" ? "Основной счёт" : "Счёт"),
            ownerId: owner.subjectId,
            actions: [],
            primary: owner.variant === "default",
            mode: wallet.currencyMode,
            allowedCurrencyIds: wallet.allowedCurrencyIds,
            bank,
            balances,
          },
          versions,
        };
      }),
    );
    const wallets: IAccountWallet[] = memberships.map(({ wallet }) => wallet);
    const storeIds = stores.map((store) => store.id);
    await new WalletActions(this.subject).populate(actorId, wallets, storeIds);
    const versions = new Map(
      memberships.flatMap((m) => m.versions).map((v) => [v.id, v]),
    );
    if (!walletId && storeIds.length) {
      const permitted = await this.subject.isAuthorizedService.allowedActions(
        actorId,
        storeIds.map((storeId) => ({
          type: "HTTP",
          method: "GET",
          route:
            "/api/rbac/subjects/" +
            actorId +
            "/ecommerce-module/stores/" +
            storeId +
            "/billing-module/wallets",
        })),
      );
      const grants = await new StoreWallet(this.subject).forStores(
        storeIds.filter((_, index) => permitted[index]),
      );
      const walletIds = [...new Set(grants.map((row) => row.walletId))];
      const available = await Promise.all(
        walletIds.map((id) =>
          this.ecommerce.storesToProducts.bank.available({ walletId: id }),
        ),
      );
      for (const row of available.flat()) {
        versions.set(row.id, row);
      }
    }
    return {
      preferredWalletId: this.preferredPersonalWallet(
        wallets,
        visibleCurrencies,
      )?.id,
      depositPaymentProviders: billing.paymentIntent.walletDepositProviders(
        orderCheckoutProviders,
      ),
      servicingBanks,
      wallets,
      currencies: visibleCurrencies,
      offers: await this.offers([...versions.values()]),
      stores: stores.map((store) => ({
        id: store.id,
        title:
          store.title?.ru || store.title?.en || store.adminTitle || store.slug,
      })),
    };
  }
  history(
    ownedIds: Set<string>,
    before?: string,
    limit?: number,
    currencies?: ReadonlySet<string>,
  ) {
    return new AccountHistory(this.subject).history(
      ownedIds,
      before,
      limit,
      currencies,
    );
  }
}
export { AccountHistory } from "./history";
export { WalletActions } from "./actions";
