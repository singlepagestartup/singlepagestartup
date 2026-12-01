import {
  currencyPrecision,
  type IModel as Currency,
} from "@sps/billing/models/currency/sdk/model";
import type {
  IWalletOverview,
  IAccountOffer,
  IAccountReceipt,
} from "@sps/rbac/models/subject/sdk/model";
import type { AccountServices } from "./access";
import { inIds } from "../../ecommerce/customer-work/utils";

export class AccountOverview {
  constructor(private readonly subject: AccountServices) {}
  private get ecommerce() {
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
      pairId: v.pairId,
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
  async read(actorId: string): Promise<IWalletOverview> {
    const billing = this.subject.modules.billing;
    const ownerships =
      await this.subject.module.subjectsToBillingModuleWallets.accessible(
        actorId,
      );
    const ownedIds = new Set(ownerships.map((x) => x.billingModuleWalletId));
    const [currencies, accounts, balanceRows, history, servicingBanks] =
      await Promise.all([
        billing.currency.find(),
        ownedIds.size ? billing.wallet.find(inIds("id", ownedIds)) : [],
        ownedIds.size
          ? billing.walletsToCurrencies.find(inIds("walletId", ownedIds))
          : [],
        this.history(ownedIds),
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
        const [service] =
          await this.ecommerce.storesToBillingModuleWallets.current({
            walletId: id,
            role: "servicing",
          });
        const bank = service
          ? await this.ecommerce.store.findById({ id: service.storeId })
          : null;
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
            primary: owner.variant === "default",
            mode: wallet.currencyMode,
            allowedCurrencyIds: wallet.allowedCurrencyIds,
            bank: bank
              ? {
                  id: bank.id,
                  assignmentId: service.id,
                  title:
                    bank.title?.ru ||
                    bank.title?.en ||
                    bank.adminTitle ||
                    bank.slug,
                }
              : null,
            balances,
          },
          versions,
        };
      }),
    );
    const versions = new Map(
      memberships.flatMap((m) => m.versions).map((v) => [v.id, v]),
    );
    return {
      servicingBanks,
      canManageRateSources: await this.subject.isAdmin(actorId),
      wallets: memberships.map((m) => m.wallet),
      currencies: visibleCurrencies,
      offers: await this.offers([...versions.values()]),
      receipts: history.items,
    };
  }
  async history(ownedIds: Set<string>, before?: string, limit = 50) {
    const history =
      await this.subject.modules.billing.transaction.listWalletOperations(
        [...ownedIds],
        { before, limit },
      );
    const receipts: IAccountReceipt[] = [];
    for (const row of history.items) {
      const post = row.walletPosting;
      if (!post) {
        const walletIds = [row.senderWalletId, row.recipientWalletId].filter(
          (id): id is string => Boolean(id && ownedIds.has(id)),
        );
        const movements: IAccountReceipt["movements"] = [];
        if (row.kind === "transfer" && row.state === "posted") {
          if (row.senderWalletId && ownedIds.has(row.senderWalletId))
            movements.push({
              walletId: row.senderWalletId,
              amount: "-" + row.amount,
              currencyId: row.currencyId,
            });
          if (row.recipientWalletId && ownedIds.has(row.recipientWalletId))
            movements.push({
              walletId: row.recipientWalletId,
              amount: row.amount,
              currencyId: row.currencyId,
            });
        }
        receipts.push({
          id: row.id,
          storeId: row.storeId,
          createdAt: new Date(row.createdAt).toISOString(),
          kind: row.kind,
          status: row.state,
          purpose: row.purpose,
          walletIds,
          movements,
          historicalTerms: "unknown",
        });
        continue;
      }
      const movements = post.legs.flatMap((leg) => [
        ...(ownedIds.has(leg.fromWalletId)
          ? [
              {
                walletId: leg.fromWalletId,
                currencyId: leg.currencyId,
                amount: "-" + leg.amount,
              },
            ]
          : []),
        ...(ownedIds.has(leg.toWalletId)
          ? [
              {
                walletId: leg.toWalletId,
                currencyId: leg.currencyId,
                amount: leg.amount,
              },
            ]
          : []),
      ]);
      const terms = post.acceptedTerms;
      const bank =
        terms.bank && typeof terms.bank === "object"
          ? (terms.bank as Record<string, unknown>)
          : terms;
      const string = (key: string) =>
        typeof bank[key] === "string" ? bank[key] : undefined;
      const fees = post.charges
        .filter(
          (f) =>
            (f.payerWalletId && ownedIds.has(f.payerWalletId)) ||
            (f.recipientWalletId && ownedIds.has(f.recipientWalletId)),
        )
        .map((f) => ({
          id: f.id,
          amount: f.amount,
          currencyId: f.currencyId,
          refundable: typeof f.refundable === "boolean" ? f.refundable : null,
          formula: typeof f.formula === "string" ? f.formula : undefined,
          payer:
            f.payer === "sender" || f.payer === "recipient"
              ? f.payer
              : undefined,
          recipientStoreId:
            typeof f.recipientStoreId === "string"
              ? f.recipientStoreId
              : undefined,
        })) as IAccountReceipt["fees"];
      if (movements.length)
        receipts.push({
          id: row.id,
          kind: post.operationType,
          createdAt: new Date(row.createdAt).toISOString(),
          storeId: post.storeId,
          purpose: post.purpose,
          status: row.state,
          historicalTerms: "recorded",
          versionId: string("versionId"),
          offerId: string("offerId"),
          rate: string("rate"),
          monetaryQuantity: string("quantity"),
          fees,
          totals: post.totals?.filter((t) => ownedIds.has(t.walletId)),
          walletIds: [...new Set(movements.map((m) => m.walletId))],
          movements,
        });
    }
    return { items: receipts, nextCursor: history.nextCursor };
  }
}
