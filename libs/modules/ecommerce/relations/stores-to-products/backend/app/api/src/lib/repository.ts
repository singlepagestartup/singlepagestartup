import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  activeRecord,
  DatabaseRepository,
  withConsistencyTransaction,
  consistencyContext,
  trackRepositoryRead,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { Table as AcceptedOffer } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents-to-stores-to-products/backend/repository/database";
import { Table as OrderPayment } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import { Table as CurrencyLink } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";
import { alias } from "drizzle-orm/pg-core";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {
  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    await trackRepositoryRead(
      OfferAttribute,
      this.db,
      {
        and: [{ column: "storesToProductsId", method: "eq", value: record.id }],
      },
      { endpoints: false },
    );
    const [price] = await this.db
      .select({ id: OfferAttribute.id })
      .from(OfferAttribute)
      .where(
        and(
          eq(OfferAttribute.storesToProductsId, record.id),
          eq(OfferAttribute.variant, "bank-price"),
        ),
      )
      .limit(1);
    if (price) {
      throw new Error(
        "Conflict error. A published bank offer has a price history",
      );
    }
    if (await this.hasAcceptedPayment(record.id)) {
      throw new Error(
        "Conflict error. An offer used in an accepted payment must keep its store and product",
      );
    }
  }

  atomic<T>(run: () => Promise<T>): Promise<T> {
    if (consistencyContext.getStore()?.database) {
      return run();
    }
    return withConsistencyTransaction(this.db, run);
  }
  async bankOfferIds(offerIds: string[]) {
    if (!offerIds.length) {
      return [];
    }
    await this.trackRead({
      and: [{ column: "id", method: "inArray", value: offerIds }],
    });
    await trackRepositoryRead(OfferAttribute, this.db, {
      and: [
        { column: "storesToProductsId", method: "inArray", value: offerIds },
      ],
    });
    const rows = await this.db
      .selectDistinct({ id: OfferAttribute.storesToProductsId })
      .from(OfferAttribute)
      .where(
        and(
          activeRecord(OfferAttribute),
          eq(OfferAttribute.variant, "bank-price"),
          inArray(OfferAttribute.storesToProductsId, offerIds),
        ),
      );
    return rows.map(({ id }) => id);
  }

  // Archived purchase snapshots still protect the original offer from edits.
  async hasAcceptedPayment(offerId: string) {
    const [payment] = await this.db
      .select({ id: AcceptedOffer.id })
      .from(AcceptedOffer)
      .innerJoin(
        OrderPayment,
        eq(OrderPayment.id, AcceptedOffer.orderPaymentAllocationId),
      )
      .where(
        and(
          eq(AcceptedOffer.offerId, offerId),
          inArray(AcceptedOffer.variant, [
            "accepted",
            "accepted-provider",
            "wallet-offer",
            "wallet-provider",
          ]),
          or(
            isNotNull(OrderPayment.purchaseSnapshot),
            isNotNull(OrderPayment.walletPurchaseTerms),
          ),
        ),
      )
      .limit(1);
    return Boolean(payment);
  }

  async lockOffer(id: string) {
    const [offer] = await this.db
      .select()
      .from(Table)
      .where(and(activeRecord(Table), eq(Table.id, id)))
      .for("update");
    return offer;
  }

  async appendBankPrice(input: {
    offerId: string;
    price: NonNullable<typeof Attribute.$inferInsert.bankPrice>;
    startsAt: Date;
    currencies: { billingModuleCurrencyId: string; variant: string }[];
  }) {
    const [attribute] = await this.db
      .insert(Attribute)
      .values({
        variant: "bank-price",
        adminTitle: input.price.sku,
        bankPrice: input.price,
        datetime: input.startsAt,
      })
      .returning({ id: Attribute.id });
    await this.db.insert(OfferAttribute).values({
      storesToProductsId: input.offerId,
      attributeId: attribute.id,
      variant: "bank-price",
    });
    await this.db.insert(CurrencyLink).values(
      input.currencies.map((currency) => ({
        ...currency,
        attributeId: attribute.id,
      })),
    );
    return attribute.id;
  }

  async selectBankPrices(filter: {
    storeId?: string;
    offerId?: string;
    currentSkuOnly?: boolean;
    limit?: number;
    at?: Date;
    from?: Date;
    to?: Date;
  }) {
    await this.trackRead(
      filter.storeId
        ? { and: [{ column: "storeId", method: "eq", value: filter.storeId }] }
        : undefined,
    );
    await trackRepositoryRead(OfferAttribute, this.db);
    await trackRepositoryRead(CurrencyLink, this.db);
    const base = alias(CurrencyLink, "bank_base");
    const quote = alias(CurrencyLink, "bank_quote_currency");
    const versions = this.db
      .select({
        id: Attribute.id,
        offerId: OfferAttribute.storesToProductsId,
        storeId: Table.storeId,
        currentSku: Table.sku,
        price: Attribute.bankPrice,
        startsAt: Attribute.datetime,
        endsAt:
          sql<Date | null>`lead(${Attribute.datetime}) over (partition by ${Table.id} order by ${Attribute.datetime}, ${Attribute.id})`
            .mapWith(Attribute.datetime)
            .as("ends_at"),
        validUntil:
          sql<Date | null>`(${Attribute.bankPrice}->>'validUntil')::timestamptz`
            .mapWith((value: string | Date) => new Date(value))
            .as("valid_until"),
        baseCurrencyId: base.billingModuleCurrencyId,
        quoteCurrencyId:
          sql<string>`coalesce(${quote.billingModuleCurrencyId}, ${base.billingModuleCurrencyId})`.as(
            "quote_currency_id",
          ),
      })
      .from(Table)
      .innerJoin(
        OfferAttribute,
        and(
          eq(OfferAttribute.storesToProductsId, Table.id),
          eq(OfferAttribute.variant, "bank-price"),
        ),
      )
      .innerJoin(
        Attribute,
        and(
          eq(Attribute.id, OfferAttribute.attributeId),
          isNotNull(Attribute.bankPrice),
          isNotNull(Attribute.datetime),
        ),
      )
      .innerJoin(
        base,
        and(
          activeRecord(base),
          eq(base.attributeId, Attribute.id),
          eq(base.variant, "bank-base-currency"),
        ),
      )
      .leftJoin(
        quote,
        and(
          activeRecord(quote),
          eq(quote.attributeId, Attribute.id),
          eq(quote.variant, "bank-quote-currency"),
        ),
      )
      .where(
        and(
          activeRecord(OfferAttribute),
          filter.storeId ? eq(Table.storeId, filter.storeId) : undefined,
          filter.offerId ? eq(Table.id, filter.offerId) : undefined,
        ),
      )
      .as("versions");
    // Compute the next publication before applying any validity or range filter.
    const at = filter.at;
    const query = this.db
      .select()
      .from(versions)
      .where(
        and(
          filter.currentSkuOnly
            ? eq(versions.currentSku, sql`${versions.price}->>'sku'`)
            : undefined,
          at
            ? and(
                lte(versions.startsAt, at),
                or(
                  isNull(versions.endsAt),
                  sql`${versions.endsAt} > ${at.toISOString()}`,
                ),
                or(
                  isNull(versions.validUntil),
                  sql`${versions.validUntil} > ${at.toISOString()}`,
                ),
              )
            : undefined,
          filter.from
            ? and(
                or(
                  isNull(versions.endsAt),
                  sql`${versions.endsAt} > ${filter.from.toISOString()}`,
                ),
                or(
                  isNull(versions.validUntil),
                  sql`${versions.validUntil} > ${filter.from.toISOString()}`,
                ),
              )
            : undefined,
          filter.to ? lt(versions.startsAt, filter.to) : undefined,
        ),
      )
      .orderBy(desc(versions.startsAt), desc(versions.id))
      .$dynamic();
    return filter.limit === undefined ? query : query.limit(filter.limit);
  }
}
