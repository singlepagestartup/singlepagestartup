import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  withConsistencyTransaction,
  consistencyContext,
} from "@sps/shared-backend-api";
import { Table } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { Table as Attribute } from "@sps/ecommerce/models/attribute/backend/repository/database";
import { Table as OfferAttribute } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database";
import { Table as CurrencyLink } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/backend/repository/database";
import { alias } from "drizzle-orm/pg-core";
import {
  and,
  desc,
  eq,
  gt,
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
    const rows = await this.db
      .selectDistinct({ id: OfferAttribute.storesToProductsId })
      .from(OfferAttribute)
      .where(
        and(
          eq(OfferAttribute.variant, "bank-price"),
          inArray(OfferAttribute.storesToProductsId, offerIds),
        ),
      );
    return rows.map(({ id }) => id);
  }

  async lockOffer(id: string) {
    const [offer] = await this.db
      .select()
      .from(Table)
      .where(eq(Table.id, id))
      .for("update");
    return offer;
  }

  async appendBankPrice(input: {
    offerId: string;
    storeId: string;
    price: NonNullable<typeof Attribute.$inferInsert.bankPrice>;
    startsAt: Date;
    baseCurrencyId: string;
    quoteCurrencyId: string;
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
    const links = [
      {
        attributeId: attribute.id,
        billingModuleCurrencyId: input.baseCurrencyId,
        variant: "bank-base-currency",
      },
    ];
    if (input.baseCurrencyId !== input.quoteCurrencyId) {
      links.push({
        attributeId: attribute.id,
        billingModuleCurrencyId: input.quoteCurrencyId,
        variant: "bank-quote-currency",
      });
    }
    await this.db.insert(CurrencyLink).values(links);
    return {
      id: attribute.id,
      offerId: input.offerId,
      storeId: input.storeId,
      startsAt: input.startsAt,
      endsAt: null,
      baseCurrencyId: input.baseCurrencyId,
      quoteCurrencyId: input.quoteCurrencyId,
      ...input.price,
      validUntil: input.price.validUntil
        ? new Date(input.price.validUntil)
        : null,
      bid: input.price.bid ?? null,
      ask: input.price.ask ?? null,
    };
  }

  private async priceHistory(filter: {
    storeId?: string;
    offerId?: string;
    active?: boolean;
    at?: Date;
    from?: Date;
    to?: Date;
  }) {
    await this.trackRead(
      filter.storeId
        ? { and: [{ column: "storeId", method: "eq", value: filter.storeId }] }
        : undefined,
    );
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
          eq(base.attributeId, Attribute.id),
          eq(base.variant, "bank-base-currency"),
        ),
      )
      .leftJoin(
        quote,
        and(
          eq(quote.attributeId, Attribute.id),
          eq(quote.variant, "bank-quote-currency"),
        ),
      )
      .where(
        and(
          filter.storeId ? eq(Table.storeId, filter.storeId) : undefined,
          filter.offerId ? eq(Table.id, filter.offerId) : undefined,
        ),
      )
      .as("versions");
    // Compute the next publication before applying any validity or range filter.
    const at = filter.active ? new Date() : filter.at;
    return {
      query: this.db
        .select()
        .from(versions)
        .where(
          and(
            filter.active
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
        .$dynamic(),
    };
  }

  async bankVersions(filter: {
    storeId: string;
    offerId?: string;
    active?: boolean;
    at?: Date;
    from?: Date;
    to?: Date;
    limit?: number;
  }) {
    const { query } = await this.priceHistory(filter);
    const rows = await (filter.active
      ? query
      : query.limit(filter.limit ?? 1000));
    return rows.flatMap(
      ({
        id,
        offerId,
        storeId,
        price,
        startsAt,
        endsAt,
        validUntil,
        baseCurrencyId,
        quoteCurrencyId,
      }) =>
        price && startsAt
          ? [
              {
                id,
                offerId,
                storeId,
                startsAt,
                endsAt,
                validUntil,
                baseCurrencyId,
                quoteCurrencyId,
                sku: price.sku,
                fees: price.fees,
                quoteSeconds: price.quoteSeconds,
                bid: price.bid ?? null,
                ask: price.ask ?? null,
              },
            ]
          : [],
    );
  }

  async servicingStoreIds(storeId?: string) {
    const { query } = await this.priceHistory({ storeId, active: true });
    const rows = await query;
    return [
      ...new Set(
        rows
          .filter(
            (row) =>
              row.baseCurrencyId === row.quoteCurrencyId ||
              row.price?.bid ||
              row.price?.ask,
          )
          .map((row) => row.storeId),
      ),
    ].sort();
  }
}
