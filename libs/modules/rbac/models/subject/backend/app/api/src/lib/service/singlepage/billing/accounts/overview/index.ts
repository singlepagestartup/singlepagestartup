import { orderCheckoutProviders } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import {
  currencyPrecision,
  type IModel as Currency,
} from "@sps/billing/models/currency/sdk/model";
import type {
  IWalletOverview,
  IWalletHistoryParams,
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
        AccountServices["modules"]["ecommerce"]["storesToProducts"]["bank"]["available"]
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
      ...(v.suspended && { suspended: v.suspended }),
      startsAt: v.startsAt.toISOString(),
      endsAt: v.endsAt?.toISOString() ?? null,
    }));
  }
  async servicingBanks() {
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
    const { assignments, currenciesByWallet, currenciesById } =
      await new StoreWallet(this.subject).withCurrencies([storeId], walletId);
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
    const records = await billing.wallet.find(
      inIds("id", new Set(wallets.keys())),
    );
    const titles = new Map(records.map((row) => [row.id, row.title]));
    const result: IStoreSettlementWallet[] = await Promise.all(
      [...wallets].map(async ([id, byCurrency]) => {
        const currencyIds = (currenciesByWallet.get(id) ?? []).filter(
          (currencyId) => currenciesById.has(currencyId),
        );
        const [bank, balances] = await Promise.all([
          this.servicingBank(id),
          Promise.all(
            currencyIds.map(async (currencyId) => {
              const currencyRoles =
                byCurrency.get(currencyId) ??
                new Set<TStoreSettlementWalletRole>();
              const row = currenciesById.get(currencyId);
              if (!row) {
                throw new Error(
                  "Conflict error. Settlement currency is unavailable",
                );
              }
              const currency = this.currency(row);
              const amounts = await billing.transaction.availableBalance(
                id,
                currencyId,
              );
              return {
                currencyId,
                code: currency.code,
                currencyTitle: currency.title,
                precision: currency.precision,
                roles: [...currencyRoles],
                acceptsTransfers: currencyRoles.size > 0,
                ...amounts,
              };
            }),
          ),
        ]);
        return {
          id,
          title: titles.get(id) ?? "",
          bank,
          storeId,
          primary: false,
          currencyIds,
          balances,
        };
      }),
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
      Boolean(id && wallet.currencyIds.includes(id));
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
    const [currencies, currenciesByWallet, servicingBanks] = await Promise.all([
      billing.currency.find(),
      ownedIds.size
        ? billing.walletsToCurrencies.currencyIdsByWallet([...ownedIds])
        : new Map<string, string[]>(),
      this.servicingBanks(),
    ]);
    const visibleCurrencies = currencies.map((c) => this.currency(c));
    const memberships = await Promise.all(
      ownerships.map(async (owner) => {
        const id = owner.billingModuleWalletId;
        const currencyIds = currenciesByWallet.get(id) ?? [];
        const bank = await this.servicingBank(id);
        const versions = bank
          ? await this.ecommerce.storesToProducts.bank.available({
              walletId: id,
              includeSuspended: true,
            })
          : [];
        const balances = await Promise.all(
          currencyIds.map(async (currencyId) => ({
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
            primary: owner.variant === "default",
            ...(owner.workPayout && { workPayout: true }),
            currencyIds,
            bank,
            balances,
          },
          versions,
        };
      }),
    );
    const wallets: IAccountWallet[] = memberships.map(({ wallet }) => wallet);
    const prices = memberships.flatMap((m) => m.versions);
    // Two wallets at one bank may carry opposite sides of the same price.
    const versions = new Map<string, (typeof prices)[number]>();
    for (const row of prices) {
      const prior = versions.get(row.id);
      versions.set(
        row.id,
        prior
          ? {
              ...row,
              bid: row.bid ?? prior.bid,
              ask: row.ask ?? prior.ask,
              ...(prior.suspended && {
                suspended: { ...prior.suspended, ...row.suspended },
              }),
            }
          : row,
      );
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
    params?: IWalletHistoryParams,
    currencies?: ReadonlySet<string>,
  ) {
    return new AccountHistory(this.subject).history(
      ownedIds,
      params,
      currencies,
    );
  }
}
export { AccountHistory } from "./history";
