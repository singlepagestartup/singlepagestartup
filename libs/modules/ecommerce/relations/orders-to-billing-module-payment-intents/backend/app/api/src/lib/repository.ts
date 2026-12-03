import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  consistencyContext,
  trackRepositoryRead,
  withConsistencyDatabase,
} from "@sps/shared-backend-api";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import {
  Table,
  walletCheckoutVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table as IntentInvoice } from "@sps/billing/relations/payment-intents-to-invoices/backend/repository/database";
import { Table as Receipt } from "@sps/billing/models/transaction/backend/repository/database";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as AttributeKey } from "@sps/ecommerce/models/attribute-key/backend/repository/database";
import { Table as KeyAttribute } from "@sps/ecommerce/relations/attribute-keys-to-attributes/backend/repository/database";
@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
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

  async bindWalletCheckout(quote: IWalletPurchaseQuote) {
    const { id, orderId, ...terms } = quote;
    await this.db.insert(Table).values({
      orderId,
      billingModulePaymentIntentId: id,
      variant: walletCheckoutVariant,
      walletPurchaseTerms: terms,
    });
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
      [Table, PaymentIntent, IntentInvoice, Invoice, Receipt].map((table) =>
        trackRepositoryRead(table, this.db),
      ),
    );
    const rows = await this.db
      .select({
        id: Table.billingModulePaymentIntentId,
        orderId: Table.orderId,
        terms: Table.walletPurchaseTerms,
        status: PaymentIntent.status,
        invoiceId: Invoice.id,
        receiptId: Receipt.id,
      })
      .from(Table)
      .innerJoin(
        PaymentIntent,
        eq(PaymentIntent.id, Table.billingModulePaymentIntentId),
      )
      .innerJoin(
        IntentInvoice,
        eq(IntentInvoice.paymentIntentId, PaymentIntent.id),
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
          sql`${Receipt.id}::text = ${Invoice.providerId}`,
          eq(PaymentIntent.status, "succeeded"),
          eq(Invoice.status, "paid"),
          eq(Receipt.operationType, "checkout"),
          eq(Receipt.state, "posted"),
        ),
      )
      .where(
        and(
          eq(Table.variant, walletCheckoutVariant),
          isNotNull(Table.walletPurchaseTerms),
          inArray(byReceipt ? Receipt.id : Table.orderId, ids),
        ),
      );
    return rows.flatMap(({ id, orderId, terms, ...payment }) =>
      terms ? [{ ...payment, terms: { ...terms, id, orderId } }] : [],
    );
  }

  async isWalletCheckoutLink(id: string) {
    const [link] = await this.db
      .select({ id: Table.id })
      .from(Table)
      .where(and(eq(Table.id, id), eq(Table.variant, walletCheckoutVariant)));
    return Boolean(link);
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
      .innerJoin(KeyAttribute, eq(KeyAttribute.attributeId, Attribute.id))
      .innerJoin(AttributeKey, eq(KeyAttribute.attributeKeyId, AttributeKey.id))
      .where(
        and(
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
      .where(inArray(Offer.id, ids))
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
