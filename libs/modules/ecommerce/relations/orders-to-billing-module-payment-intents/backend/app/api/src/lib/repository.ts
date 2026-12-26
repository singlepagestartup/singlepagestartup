import "reflect-metadata";
import { Table as DepositWallet } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-billing-module-wallets/backend/repository/database";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import {
  Table,
  walletCheckoutVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Receipt } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Assignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database";
import { Table as OfferProvider } from "@sps/ecommerce/relations/stores-to-products-to-stores-to-products/backend/repository/database";
import { Table as WalletAssignment } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-billing-module-wallets/backend/repository/database";
import { Table as Tariff } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products-to-attributes/backend/repository/database";
import { Table as PaidLine } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-orders-to-products/backend/repository/database";
import { Table as PaidOffer } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/backend/repository/database";
import type { IWalletPurchaseTerms } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as AttributeKey } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { Table as KeyAttribute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/repository/database";
import { Table as IntentCurrency } from "@sps/billing/relations/payment-intents-to-currencies/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  async hasOrderPayments(orderId: string, includeUnpaid = false) {
    await trackRepositoryRead(Table, this.db, {
      and: [{ column: "orderId", method: "eq", value: orderId }],
    });
    const [record] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(
        and(
          eq(Table.orderId, orderId),
          includeUnpaid
            ? undefined
            : or(
                isNotNull(Table.walletPurchaseTerms),
                isNotNull(Table.depositCreditedAt),
              ),
        ),
      )
      .limit(1);
    return Boolean(record);
  }

  async hasDepositWallet(id: string) {
    await trackRepositoryRead(DepositWallet, this.db, {
      and: [
        {
          column: "orderPaymentAllocationId",
          method: "eq",
          value: id,
        },
      ],
    });
    const [wallet] = await this.db
      .select({ id: DepositWallet.id })
      .from(DepositWallet)
      .where(
        and(
          eq(DepositWallet.variant, "deposit"),
          eq(DepositWallet.orderPaymentAllocationId, id),
        ),
      )
      .limit(1);
    return Boolean(wallet);
  }

  private checkPublicQuery(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    const clauses = [
      ...(props?.params?.filters?.and ?? []),
      ...(props?.params?.filters?.or ?? []),
      ...(props?.params?.orderBy?.and ?? []),
    ];
    if (
      clauses.some(
        (clause) =>
          clause.column?.trim().split("->>")[0] === "walletPurchaseTerms",
      )
    ) {
      throw new Error(
        "Validation error. Unknown public payment relation column",
      );
    }
  }

  override find(
    props?: Parameters<DatabaseRepository<typeof Table>["find"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.find(props);
  }

  override count(
    props?: Parameters<DatabaseRepository<typeof Table>["count"]>[0],
  ) {
    this.checkPublicQuery(props);
    return super.count(props);
  }

  async bindWalletCheckout(input: {
    orderId: string;
    paymentIntentId: string;
    terms: IWalletPurchaseTerms;
    lines: { lineId: string; offerId: string; providerOfferId?: string }[];
    assignments: {
      assignmentId: string;
      variant: string;
      orderIndex: number;
    }[];
    tariff?: string;
  }) {
    const [payment] = await this.db
      .insert(Table)
      .values({
        orderId: input.orderId,
        billingModulePaymentIntentId: input.paymentIntentId,
        variant: walletCheckoutVariant,
        walletPurchaseTerms: input.terms,
      })
      .returning({ id: Table.id });
    const orderPaymentAllocationId = payment.id;
    if (input.lines.length) {
      await this.db.insert(PaidLine).values(
        input.lines.map((l, orderIndex) => ({
          orderPaymentAllocationId,
          variant: "wallet-line",
          orderIndex,
          orderLineId: l.lineId,
        })),
      );
      await this.db.insert(PaidOffer).values(
        input.lines.flatMap((l, orderIndex) => [
          {
            orderPaymentAllocationId,
            variant: "wallet-offer",
            orderIndex,
            offerId: l.offerId,
          },
          ...(l.providerOfferId
            ? [
                {
                  orderPaymentAllocationId,
                  variant: "wallet-provider",
                  orderIndex,
                  offerId: l.providerOfferId,
                },
              ]
            : []),
        ]),
      );
    }
    await this.db.insert(WalletAssignment).values(
      input.assignments.map(({ assignmentId, variant, orderIndex }) => ({
        orderPaymentAllocationId,
        storesToBillingModuleWalletsId: assignmentId,
        variant,
        orderIndex,
      })),
    );
    if (input.tariff)
      await this.db.insert(Tariff).values({
        orderPaymentAllocationId,
        storesToProductsToAttributesId: input.tariff,
        variant: "bank-tariff",
      });
  }

  async releaseWalletCheckoutSelection(paymentIntentId: string) {
    await trackRepositoryRead(PaymentIntent, this.db, {
      and: [{ column: "id", method: "eq", value: paymentIntentId }],
    });
    const canceled = this.db
      .select({ id: PaymentIntent.id })
      .from(PaymentIntent)
      .where(
        and(
          activeRecord(PaymentIntent),
          eq(PaymentIntent.id, paymentIntentId),
          eq(PaymentIntent.status, "canceled"),
        ),
      );
    const rows = await this.db
      .update(Table)
      .set({ walletPurchaseTerms: null })
      .where(
        and(
          activeRecord(Table),
          eq(Table.variant, walletCheckoutVariant),
          inArray(Table.billingModulePaymentIntentId, canceled),
        ),
      )
      .returning({ id: Table.id });
    const ids = rows.map((row) => row.id);
    if (!ids.length) return;
    for (const table of [PaidLine, PaidOffer, WalletAssignment, Tariff]) {
      await this.db
        .delete(table)
        .where(inArray(table.orderPaymentAllocationId, ids));
    }
  }

  async workForWalletCheckout(orderId: string) {
    await trackRepositoryRead(Order, this.db);
    const [order] = await this.db
      .select({ work: Order.fulfillmentWork })
      .from(Order)
      .where(and(activeRecord(Order), eq(Order.id, orderId)));
    return order?.work;
  }
  async walletProviderOffers(offerIds: string[]) {
    if (!offerIds.length) return [];
    await Promise.all(
      [OfferProvider, Offer].map((t) => trackRepositoryRead(t, this.db)),
    );
    return this.db
      .select({
        offerId: OfferProvider.sourceStoresToProductsId,
        provider: Offer,
      })
      .from(OfferProvider)
      .innerJoin(Offer, eq(Offer.id, OfferProvider.targetStoresToProductsId))
      .where(
        and(
          activeRecord(OfferProvider),
          eq(OfferProvider.variant, "fulfilled-by"),
          inArray(OfferProvider.sourceStoresToProductsId, offerIds),
        ),
      );
  }
  async checkoutTariff(offerId: string, versionId: string) {
    await Promise.all(
      [OfferAttribute, Attribute].map((t) => trackRepositoryRead(t, this.db)),
    );
    const [row] = await this.db
      .select({ id: OfferAttribute.id, price: Attribute.bankPrice })
      .from(OfferAttribute)
      .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
      .where(
        and(
          activeRecord(OfferAttribute),
          eq(OfferAttribute.variant, "bank-price"),
          eq(OfferAttribute.storesToProductsId, offerId),
          eq(OfferAttribute.attributeId, versionId),
        ),
      );
    return row;
  }

  async walletCheckoutFacts(ids: string[]) {
    await Promise.all(
      [
        PaidLine,
        PaidOffer,
        WalletAssignment,
        Tariff,
        Offer,
        Assignment,
        OfferAttribute,
        Attribute,
      ].map((t) => trackRepositoryRead(t, this.db)),
    );
    const [lines, offers, assignments, tariffs] = await Promise.all([
      this.db
        .select()
        .from(PaidLine)
        .where(
          and(
            activeRecord(PaidLine),
            eq(PaidLine.variant, "wallet-line"),
            inArray(PaidLine.orderPaymentAllocationId, ids),
          ),
        ),
      this.db
        .select({ link: PaidOffer, offer: Offer })
        .from(PaidOffer)
        .innerJoin(Offer, eq(Offer.id, PaidOffer.offerId))
        .where(
          and(
            activeRecord(PaidOffer),
            inArray(PaidOffer.variant, ["wallet-offer", "wallet-provider"]),
            inArray(PaidOffer.orderPaymentAllocationId, ids),
          ),
        ),
      this.db
        .select({ link: WalletAssignment, assignment: Assignment })
        .from(WalletAssignment)
        .innerJoin(
          Assignment,
          eq(Assignment.id, WalletAssignment.storesToBillingModuleWalletsId),
        )
        .where(
          and(
            activeRecord(WalletAssignment),
            inArray(WalletAssignment.orderPaymentAllocationId, ids),
          ),
        ),
      this.db
        .select({
          link: Tariff,
          offer: Offer,
          price: Attribute.bankPrice,
          versionId: Attribute.id,
          publishedAt: Attribute.datetime,
        })
        .from(Tariff)
        .innerJoin(
          OfferAttribute,
          eq(OfferAttribute.id, Tariff.storesToProductsToAttributesId),
        )
        .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
        .innerJoin(Offer, eq(Offer.id, OfferAttribute.storesToProductsId))
        .where(
          and(
            activeRecord(Tariff),
            eq(Tariff.variant, "bank-tariff"),
            inArray(Tariff.orderPaymentAllocationId, ids),
          ),
        ),
    ]);
    return { lines, offers, assignments, tariffs };
  }

  async walletCheckouts(
    filter: { receiptIds: string[] } | { orderIds: string[] },
  ) {
    const byReceipt = "receiptIds" in filter;
    const ids = byReceipt ? filter.receiptIds : filter.orderIds;
    if (!ids.length) {
      return [];
    }
    await Promise.all(
      [Table, Order, PaymentIntent, IntentInvoice, Invoice, Receipt].map(
        (table) => trackRepositoryRead(table, this.db),
      ),
    );
    const rows = await this.db
      .selectDistinct({
        linkId: Table.id,
        id: Table.billingModulePaymentIntentId,
        currencyId: PaymentIntent.checkoutCurrencyId,
        amount: sql<string>`trim_scale(${PaymentIntent.amount})::text`,
        interval: PaymentIntent.interval,
        work: Order.fulfillmentWork,
        orderId: Table.orderId,
        terms: Table.walletPurchaseTerms,
        status: PaymentIntent.status,
        invoiceId: Invoice.id,
        receiptId: Receipt.id,
      })
      .from(Table)
      .innerJoin(Order, eq(Order.id, Table.orderId))
      .innerJoin(
        PaymentIntent,
        eq(PaymentIntent.id, Table.billingModulePaymentIntentId),
      )
      .innerJoin(
        IntentInvoice,
        and(
          activeRecord(IntentInvoice),
          eq(IntentInvoice.paymentIntentId, PaymentIntent.id),
        ),
      )
      .innerJoin(
        Invoice,
        and(
          eq(Invoice.id, IntentInvoice.invoiceId),
          eq(Invoice.provider, "wallet"),
        ),
      )
      .leftJoin(
        Receipt,
        and(
          activeRecord(Receipt),
          sql`${Receipt.id}::text = ${Invoice.providerId}`,
          eq(PaymentIntent.status, "succeeded"),
          eq(Invoice.status, "paid"),
          eq(Receipt.operationType, "checkout"),
          eq(Receipt.state, "posted"),
        ),
      )
      .where(
        and(
          activeRecord(Table),
          eq(Table.variant, walletCheckoutVariant),
          isNotNull(Table.walletPurchaseTerms),
          inArray(byReceipt ? Receipt.id : Table.orderId, ids),
        ),
      );
    return rows;
  }

  // Lock and protect server-managed allocations even if they are archived.
  async lockAllocation(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
  }

  async isWalletCheckoutLink(id: string) {
    await this.trackRead({ and: [{ column: "id", method: "eq", value: id }] });
    const [link] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(eq(Table.id, id), eq(Table.variant, walletCheckoutVariant)));
    return Boolean(link);
  }

  async offerParties(ids: string[]) {
    if (!ids.length) {
      return new Map<string, { productId: string; storeId: string }>();
    }
    await trackRepositoryRead(Offer, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({
        id: Offer.id,
        productId: Offer.productId,
        storeId: Offer.storeId,
      })
      .from(Offer)
      .where(and(activeRecord(Offer), inArray(Offer.id, ids)));
    return new Map(rows.map((row) => [row.id, row]));
  }

  async currentProviderOffer(offerId: string, storeId: string) {
    await trackRepositoryRead(OfferProvider, this.db, {
      and: [
        { column: "sourceStoresToProductsId", method: "eq", value: offerId },
      ],
    });
    await trackRepositoryRead(Offer, this.db);
    const [row] = await this.db
      .select({ id: Offer.id })
      .from(OfferProvider)
      .innerJoin(Offer, eq(Offer.id, OfferProvider.targetStoresToProductsId))
      .where(
        and(
          activeRecord(OfferProvider),
          eq(OfferProvider.sourceStoresToProductsId, offerId),
          eq(OfferProvider.variant, "fulfilled-by"),
          eq(Offer.storeId, storeId),
        ),
      );
    if (!row) {
      throw new Error(
        "Conflict error. The accepted provider offer changed before the reservation",
      );
    }
    return row.id;
  }

  async currenciesForIntents(ids: string[]) {
    const currencies = new Map<string, string>();
    if (!ids.length) {
      return currencies;
    }
    await trackRepositoryRead(IntentCurrency, this.db, {
      and: [{ column: "paymentIntentId", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({
        intentId: IntentCurrency.paymentIntentId,
        currencyId: IntentCurrency.currencyId,
      })
      .from(IntentCurrency)
      .where(
        and(
          activeRecord(IntentCurrency),
          inArray(IntentCurrency.paymentIntentId, ids),
          eq(IntentCurrency.variant, "default"),
        ),
      );
    for (const row of rows) {
      const current = currencies.get(row.intentId);
      if (current && current !== row.currencyId) {
        throw new Error(
          "Conflict error. The payment intent has multiple checkout currencies",
        );
      }
      currencies.set(row.intentId, row.currencyId);
    }
    return currencies;
  }

  stockQuery(offerIds: string[], attributeKey: string) {
    return this.db
      .select({
        offerId: OfferAttribute.storesToProductsId,
        attributeId: Attribute.id,
        number: Attribute.number,
      })
      .from(OfferAttribute)
      .innerJoin(Attribute, eq(Attribute.id, OfferAttribute.attributeId))
      .innerJoin(
        KeyAttribute,
        and(
          activeRecord(KeyAttribute),
          eq(KeyAttribute.attributeId, Attribute.id),
        ),
      )
      .innerJoin(AttributeKey, eq(KeyAttribute.attributeKeyId, AttributeKey.id))
      .where(
        and(
          activeRecord(OfferAttribute),
          inArray(OfferAttribute.storesToProductsId, offerIds),
          eq(AttributeKey.slug, attributeKey),
        ),
      );
  }

  async stockRowsForOffers(offerIds: string[], attributeKey: string) {
    if (!offerIds.length) {
      return [];
    }
    await Promise.all([
      trackRepositoryRead(OfferAttribute, this.db, {
        and: [
          { column: "storesToProductsId", method: "inArray", value: offerIds },
        ],
      }),
      trackRepositoryRead(Attribute, this.db),
      trackRepositoryRead(KeyAttribute, this.db),
      trackRepositoryRead(AttributeKey, this.db),
    ]);
    return this.stockQuery(offerIds, attributeKey);
  }

  async lockOffers(props: { offerIds: string[] }): Promise<void> {
    if (!consistencyContext.getStore()?.database) {
      throw new Error(
        "Conflict error. Offer locks require an owner transaction",
      );
    }
    const ids = [...new Set(props.offerIds)].sort();
    if (!ids.length) {
      return;
    }
    await trackRepositoryRead(Offer, this.db, {
      and: [{ column: "id", method: "inArray", value: ids }],
    });
    const rows = await this.db
      .select({ id: Offer.id })
      .from(Offer)
      .where(and(activeRecord(Offer), inArray(Offer.id, ids)))
      .orderBy(asc(Offer.id))
      .for("update");
    if (rows.length !== ids.length) {
      throw new Error("Not Found error. A reserved offer is missing");
    }
  }

  withOfferLocks<T>(
    props: { offerIds: string[] },
    operation: () => Promise<T>,
  ): Promise<T> {
    const run = async () => {
      await this.lockOffers(props);
      return operation();
    };
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return this.db.transaction((tx) => withConsistencyDatabase(tx, run));
  }
}
