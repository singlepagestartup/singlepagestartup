import { orderCheckoutProviders } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import {
  currencyPrecision,
  type IModel as Currency,
} from "@sps/billing/models/currency/sdk/model";
import type {
  IWalletOverview,
  IAccountWallet,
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
  preferredPersonalWallet(
    wallets: IWalletOverview["wallets"],
    currencies: IWalletOverview["currencies"],
    subjectId: string,
  ) {
    const personal = wallets.filter((wallet) => wallet.ownerId === subjectId);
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
    const wallets = memberships.map(({ wallet }) => wallet);
    return {
      preferredWalletId: this.preferredPersonalWallet(
        wallets,
        visibleCurrencies,
        actorId,
      )?.id,
      depositPaymentProviders: billing.paymentIntent.walletDepositProviders(
        orderCheckoutProviders,
      ),
      servicingBanks,
      wallets,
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
    const receiptIds = history.items.map((row) => row.id);
    if (!receiptIds.length)
      return { items: [], nextCursor: history.nextCursor };
    const [refunds, quotes, work] = await Promise.all([
      this.ecommerce.ordersToBillingModuleTransactions.refundOrigins(
        receiptIds,
      ),
      this.ecommerce.storesToProducts.bank.acceptedForReceipts(receiptIds),
      this.subject.module.subjectsToBillingModuleTransactions.forWalletHistory([
        ...new Set(
          history.items.flatMap((row) =>
            row.reservationId ? [row.id, row.reservationId] : [row.id],
          ),
        ),
      ]),
    ]);
    const checkouts =
      await this.ecommerce.order.walletSettlement.acceptedForReceipts([
        ...receiptIds,
        ...refunds.values(),
      ]);
    const allocation = this.ecommerce.ordersToBillingModuleTransactions;
    const returnedFees = refunds.size
      ? await allocation.find(
          inIds("transactionId", refunds.keys(), { purpose: "fee-refund" }),
        )
      : [];
    const originalIds = returnedFees.flatMap((row) =>
      row.originalAllocationId ? [row.originalAllocationId] : [],
    );
    const originals = originalIds.length
      ? await allocation.find(inIds("id", originalIds))
      : [];
    const byAllocation = new Map(
      originals.map((row) => [row.id, row.chargeId]),
    );
    const originalChargeId = new Map(
      returnedFees.map((row) => [
        row.transactionId + ":" + row.chargeId,
        row.originalAllocationId
          ? byAllocation.get(row.originalAllocationId)
          : null,
      ]),
    );
    const workByTransaction = new Map(work.map((row) => [row.id, row]));
    const supplierIds = new Set(work.map((row) => row.storeId));
    const supplierStores = supplierIds.size
      ? await this.ecommerce.store.find(inIds("id", supplierIds))
      : [];
    const supplierNames = new Map(
      supplierStores.map((store) => [
        store.id,
        store.title?.ru || store.title?.en || store.adminTitle || store.slug,
      ]),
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
        const workRecord = workByTransaction.get(row.id);
        const reservation = row.reservationId
          ? workByTransaction.get(row.reservationId)
          : workRecord;
        const storeId = reservation?.storeId ?? workRecord?.storeId;
        const agentPayout =
          row.purpose === "agent-work-payout" ||
          (reservation?.workFunding?.payer === "store-owner" &&
            row.purpose === "agent-work" &&
            row.kind === "transfer" &&
            Boolean(reservation.workFunding.assignmentId));
        receipts.push({
          id: row.id,
          storeId,
          storeTitle: storeId ? supplierNames.get(storeId) : undefined,
          workPayer: agentPayout
            ? "store-owner"
            : reservation?.workFunding?.payer,
          agentSubjectId: agentPayout ? workRecord?.recipientId : undefined,
          createdAt: new Date(row.createdAt).toISOString(),
          kind: row.kind,
          status: row.state,
          purpose: row.purpose,
          walletIds,
          movements,
          historicalTerms: reservation?.workFunding ? "recorded" : "unknown",
        });
        continue;
      }
      const movements: IAccountReceipt["movements"] = post.movements.flatMap(
        (movement) => [
          ...(ownedIds.has(movement.fromWalletId)
            ? [
                {
                  walletId: movement.fromWalletId,
                  currencyId: movement.currencyId,
                  amount: "-" + movement.amount,
                },
              ]
            : []),
          ...(ownedIds.has(movement.toWalletId)
            ? [
                {
                  walletId: movement.toWalletId,
                  currencyId: movement.currencyId,
                  amount: movement.amount,
                },
              ]
            : []),
        ],
      );
      if (post.operationType === "deposit") {
        for (const credit of post.totals) {
          if (ownedIds.has(credit.walletId)) {
            movements.push({
              walletId: credit.walletId,
              currencyId: credit.currencyId,
              amount: credit.credited,
            });
          }
        }
      }
      const checkout = checkouts.get(refunds.get(row.id) ?? row.id);
      const bank = quotes.get(row.id) ?? checkout?.bank;
      const acceptedFees = checkout?.charges ?? bank?.charges ?? [];
      const fees = post.charges.flatMap((charge) => {
        if (
          !(charge.payerWalletId && ownedIds.has(charge.payerWalletId)) &&
          !(charge.recipientWalletId && ownedIds.has(charge.recipientWalletId))
        )
          return [];
        const chargeId = refunds.has(row.id)
          ? originalChargeId.get(row.id + ":" + charge.id)
          : charge.id;
        const fee = acceptedFees.find((f) => f.id === chargeId);
        return [
          {
            id: charge.id,
            amount: charge.amount,
            currencyId: charge.currencyId,
            refundable: fee?.refundable ?? null,
            formula: fee?.formula,
            payer: fee?.payer,
            recipientStoreId: fee?.recipientStoreId,
          },
        ];
      });
      if (movements.length)
        receipts.push({
          id: row.id,
          kind: post.operationType,
          createdAt: new Date(row.createdAt).toISOString(),
          storeId: bank?.storeId ?? checkout?.servicing?.storeId,
          purpose: post.purpose,
          status: row.state,
          historicalTerms:
            bank || checkout || post.operationType === "deposit"
              ? "recorded"
              : "unknown",
          versionId: bank?.versionId,
          offerId: bank?.offerId,
          rate: bank?.rate,
          monetaryQuantity: bank?.quantity,
          fees,
          totals: post.totals?.filter((t) => ownedIds.has(t.walletId)),
          walletIds: [...new Set(movements.map((m) => m.walletId))],
          movements,
        });
    }
    return { items: receipts, nextCursor: history.nextCursor };
  }
}
