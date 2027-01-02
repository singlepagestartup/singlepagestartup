import type { IModel as IAttribute } from "@sps/ecommerce/models/attribute/sdk/model";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { BankOffers } from "../startup/bank";
import { createModule } from "../module";
import { createModules } from "@sps/ecommerce/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { inject, injectable } from "inversify";
import { CRUDService, DI } from "@sps/shared-backend-api";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import { Table } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import type { Service as ReservationsService } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/service";
import { OfferDI } from "../../di";
import {
  productSubscriptionInterval,
  type Service as Catalog,
} from "./catalog";
import type {
  IAddressSuggestionsInput,
  IOfferQuoteInput,
  IOfferQuote,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { Repository } from "../../repository";
import { Service as Quote } from "../startup/quote";
import { Service as AddressSuggestions } from "../startup/address-suggestions";
import {
  deliveryRouting,
  QuoteRoutes,
  type IDeliveryRouting,
} from "../startup/quote/routing";

export interface IQuoteOptions {
  fulfilledLineIds?: readonly string[];
}

const previewRoutes = new WeakMap<IOfferQuote, QuoteRoutes>();

@injectable()
export class Service extends CRUDService<typeof Table.$inferSelect> {
  declare repository: Repository;

  private async commerce() {
    const { createServices } =
      await import("@sps/ecommerce/backend/app/api/src/lib/services");
    return this.appAssembly.getOrCreate(createServices);
  }

  purchaseHistoryProjection(alias: string) {
    return this.selectProjection(alias, undefined, true);
  }

  lockOffers(props: { offerIds: string[] }) {
    return this.repository.lockOffers(props);
  }

  async hasBankPrice(id: string) {
    const prices =
      this.module.storesToProductsToAttributes.purchaseHistoryProjection(
        "protected_prices",
      );
    const OfferAttribute = prices.records;
    await prices.track({
      and: [{ column: "storesToProductsId", method: "eq", value: id }],
    });
    const [price] = await this.readQueries
      .select({ id: OfferAttribute.id })
      .from(OfferAttribute)
      .where(
        and(
          eq(OfferAttribute.storesToProductsId, id),
          eq(OfferAttribute.variant, "bank-price"),
        ),
      )
      .limit(1);
    return Boolean(price);
  }

  async bankOfferIds(offerIds: string[]) {
    if (!offerIds.length) {
      return [];
    }
    await this.readProjection("offers").track({
      and: [{ column: "id", method: "inArray", value: offerIds }],
    });
    const prices =
      this.module.storesToProductsToAttributes.readProjection(
        "bank_offer_links",
      );
    const OfferAttribute = prices.records;
    await prices.track({
      and: [
        { column: "storesToProductsId", method: "inArray", value: offerIds },
      ],
    });
    const rows = await this.readQueries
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

  // Archived purchase snapshots still protect the original offer from edits.
  async hasAcceptedPayment(offerId: string) {
    const services = await this.commerce();
    const accepted =
      services.ordersToBillingModulePaymentIntentsToStoresToProducts.purchaseHistoryProjection(
        "accepted_offers",
      );
    const payments =
      services.ordersToBillingModulePaymentIntents.purchaseHistoryProjection(
        "accepted_payments",
      );
    const AcceptedOffer = accepted.records;
    const OrderPayment = payments.records;
    await accepted.track({
      and: [{ column: "offerId", method: "eq", value: offerId }],
    });
    await payments.track();
    const [payment] = await this.readQueries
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

  async appendBankPrice(input: {
    offerId: string;
    price: NonNullable<IAttribute["bankPrice"]>;
    startsAt: Date;
    currencies: { billingModuleCurrencyId: string; variant: string }[];
  }) {
    const attribute = await this.module.attribute.publishBankPrice(
      input.price,
      input.startsAt,
    );
    await this.module.storesToProductsToAttributes.publishBankPrice(
      input.offerId,
      attribute.id,
    );
    await (
      await this.commerce()
    ).attributesToBillingModuleCurrencies.publishBankPrice(
      attribute.id,
      input.currencies,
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
    const offers = this.purchaseHistoryProjection("priced_offers");
    const prices =
      this.module.storesToProductsToAttributes.readProjection(
        "published_prices",
      );
    const attributes =
      this.module.attribute.purchaseHistoryProjection("price_versions");
    const currencies = (await this.commerce())
      .attributesToBillingModuleCurrencies;
    const baseLinks = currencies.readProjection("bank_base");
    const quoteLinks = currencies.readProjection("bank_quote_currency");
    const base = baseLinks.records;
    const quote = quoteLinks.records;
    const Table = offers.records;
    const OfferAttribute = prices.records;
    const Attribute = attributes.records;
    await offers.track(
      filter.storeId
        ? { and: [{ column: "storeId", method: "eq", value: filter.storeId }] }
        : undefined,
    );
    await Promise.all([
      prices.track(),
      attributes.track(),
      baseLinks.track(),
      quoteLinks.track(),
    ]);
    const versions = this.readQueries
      .select({
        id: sql`${Attribute.id}`.mapWith(Attribute.id).as("version_id"),
        offerId: sql`${OfferAttribute.storesToProductsId}`
          .mapWith(OfferAttribute.storesToProductsId)
          .as("offer_id"),
        storeId: sql`${Table.storeId}`.mapWith(Table.storeId).as("store_id"),
        currentSku: sql`${Table.sku}`.mapWith(Table.sku).as("current_sku"),
        price: sql`${Attribute.bankPrice}`
          .mapWith(Attribute.bankPrice)
          .as("price"),
        startsAt: sql`${Attribute.datetime}`
          .mapWith(Attribute.datetime)
          .as("starts_at"),
        endsAt:
          sql<Date | null>`lead(${Attribute.datetime}) over (partition by ${Table.id} order by ${Attribute.datetime}, ${Attribute.id})`
            .mapWith(Attribute.datetime)
            .as("ends_at"),
        validUntil:
          sql<Date | null>`(${Attribute.bankPrice}->>'validUntil')::timestamptz`
            .mapWith((value: string | Date) => new Date(value))
            .as("valid_until"),
        baseCurrencyId: sql`${base.billingModuleCurrencyId}`
          .mapWith(base.billingModuleCurrencyId)
          .as("base_currency_id"),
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
    const at = filter.at;
    const query = this.readQueries
      .select()
      .from(versions)
      .where(
        and(
          filter.currentSkuOnly
            ? eq(versions.currentSku, sql`${versions.price}->>'sku'`)
            : undefined,
          at
            ? and(
                sql`${versions.startsAt} <= ${at.toISOString()}`,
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
          filter.to
            ? sql`${versions.startsAt} < ${filter.to.toISOString()}`
            : undefined,
        ),
      )
      .orderBy(desc(versions.startsAt), desc(versions.id))
      .$dynamic();
    return filter.limit === undefined ? query : query.limit(filter.limit);
  }
  // An archived offer still identifies the product selected when the task opened.
  taskHistoryProjection(alias: string) {
    return this.repository.taskHistoryProjection(alias);
  }

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (await this.hasBankPrice(record.id)) {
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

  get bank() {
    return new BankOffers(this);
  }

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  constructor(
    @inject(DI.IRepository) repository: Repository,
    @inject(OfferDI.ICatalogService)
    readonly catalog: Pick<
      Catalog,
      "catalog" | "addressSuggestionsOffer" | "storeAttributes"
    >,
    @inject(OfferDI.IReservationsService)
    readonly reservations: Pick<ReservationsService, "reservedQuantities">,
  ) {
    super(repository);
  }

  private async writeOffer<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      const cause = error instanceof Error && error.cause ? error.cause : error;
      if (
        cause &&
        typeof cause === "object" &&
        "code" in cause &&
        cause.code === "23P01" &&
        "constraint_name" in cause &&
        cause.constraint_name === "sps_ee_one_store_per_product"
      ) {
        throw new Error(
          "Conflict error. Another store has an active or archived offer for this product",
        );
      }
      throw error;
    }
  }

  protected override insert(data: Record<string, unknown>) {
    return this.writeOffer(() => super.insert(data));
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (!props.data.storeId && !props.data.productId) {
      return super.update(props);
    }
    return this.repository.atomic(async () => {
      const offer = await this.repository.lockOffer(props.id);
      if (!offer) {
        return null;
      }
      const reassigned =
        (props.data.storeId && props.data.storeId !== offer.storeId) ||
        (props.data.productId && props.data.productId !== offer.productId);
      if (reassigned) {
        if (await this.hasAcceptedPayment(offer.id)) {
          throw new Error(
            "Conflict error. An offer used in an accepted payment must keep its store and product",
          );
        }
        if ((await this.bankOfferIds([offer.id])).length) {
          throw new Error(
            "Conflict error. A published bank offer must keep its issuing Store and service",
          );
        }
      }
      return this.writeOffer(() => super.update(props));
    });
  }

  protected resolveDeliveryRouting(): IDeliveryRouting {
    return deliveryRouting();
  }

  async addressSuggestions(
    input: IAddressSuggestionsInput,
    signal?: AbortSignal,
  ) {
    return new AddressSuggestions({
      catalog: this.catalog,
      routing: () => this.resolveDeliveryRouting(),
    }).execute(input, signal);
  }

  async quote(input: IOfferQuoteInput, options: IQuoteOptions = {}) {
    const [quote] = await this.quoteMany([input], options);
    return quote;
  }

  async workTariff(offerId: string, proposedFormula?: string) {
    return this.readWorkOffer(offerId, (quote, offer) =>
      quote.workTariff(offer, proposedFormula),
    );
  }

  async workPricing(offerId: string) {
    return this.readWorkOffer(offerId, (quote, offer) =>
      quote.workPricing(offer),
    );
  }

  async storeWorkReserveUsd(
    storeId: string,
    currencyId: string,
    precision: number,
    fallback: string,
  ) {
    const attributes = await this.catalog.storeAttributes(storeId);
    return Quote.storeWorkReserveUsd(
      attributes,
      currencyId,
      precision,
      fallback,
    );
  }

  async workFunding(offerId: string) {
    return this.readWorkOffer(offerId, (quote, offer) =>
      quote.workFunding(offer),
    );
  }

  private async readWorkOffer<T>(
    offerId: string,
    read: (quote: Quote, offer: typeof Table.$inferSelect) => T,
  ) {
    const catalog = await this.catalog.catalog(offerId);
    const offer = catalog.offers.get(offerId);
    if (!offer) {
      return undefined;
    }
    try {
      const quote = new Quote({
        catalog,
        held: {},
        routing: () => this.resolveDeliveryRouting(),
        precision: currencyPrecision,
        now: new Date(),
      });
      return read(quote, offer);
    } catch (error) {
      throw new Error(
        `Configuration error. ${error instanceof Error ? error.message : "Invalid work tariff"}`,
      );
    }
  }

  async quoteMany(
    inputs: IOfferQuoteInput[],
    options: IQuoteOptions = {},
  ): Promise<IOfferQuote[]> {
    const routes = new QuoteRoutes(() => this.resolveDeliveryRouting());
    const quotes = await this.calculateMany(
      inputs,
      inputs.map(() => routes),
      options,
    );
    routes.freeze();
    for (const quote of quotes) {
      previewRoutes.set(quote, routes);
    }
    return quotes;
  }

  async quoteUnderLock(
    input: IOfferQuoteInput,
    preview: IOfferQuote,
    options: IQuoteOptions = {},
  ) {
    const [current] = await this.quotesUnderLock([input], [preview], options);
    return current;
  }

  async quotesUnderLock(
    inputs: IOfferQuoteInput[],
    previews: IOfferQuote[],
    options: IQuoteOptions & { allowIncompleteDelivery?: boolean } = {},
  ) {
    if (inputs.length !== previews.length) {
      throw new Error("Conflict error. Missing offer quote");
    }
    const routes = previews.map((preview) => {
      const evidence = previewRoutes.get(preview);
      if (!evidence || Date.parse(preview.expiresAt) <= Date.now()) {
        throw new Error("Conflict error. Offer quote expired");
      }
      return evidence;
    });
    const current = await this.calculateMany(inputs, routes, options);
    for (const [index, quote] of current.entries()) {
      const hasBlockingIssue = quote.issues.some(
        (issue) =>
          !options.allowIncompleteDelivery || issue.code !== "address_required",
      );
      if (quote.version !== previews[index].version || hasBlockingIssue) {
        throw new Error("Conflict error. Offer conditions changed");
      }
    }
    return current;
  }

  private async calculateMany(
    inputs: IOfferQuoteInput[],
    routes: QuoteRoutes[],
    options: IQuoteOptions,
  ) {
    if (!inputs.length) {
      return [];
    }
    const catalog = await this.catalog.catalog(
      inputs.map((input) => input.offerId),
    );
    const held = await this.reservations.reservedQuantities({
      offerIds: [...catalog.offers.keys()],
    });
    const now = new Date();
    const results: IOfferQuote[] = [];
    for (const [index, input] of inputs.entries()) {
      const calculator = new Quote({
        catalog,
        held,
        now,
        routing: () => routes[index],
        precision: currencyPrecision,
        fulfillmentAlreadySatisfied: Boolean(
          input.lineId && options.fulfilledLineIds?.includes(input.lineId),
        ),
      });
      results.push(await calculator.execute(input));
    }
    return results;
  }

  async quoteCurrencies(input: IOfferQuoteInput, options: IQuoteOptions = {}) {
    const catalog = await this.catalog.catalog(input.offerId);
    const held = await this.reservations.reservedQuantities({
      offerIds: [...catalog.offers.keys()],
    });
    const routes = new QuoteRoutes(() => this.resolveDeliveryRouting());
    const calculator = new Quote({
      catalog,
      held,
      now: new Date(),
      routing: () => routes,
      precision: currencyPrecision,
      fulfillmentAlreadySatisfied: Boolean(
        input.lineId && options.fulfilledLineIds?.includes(input.lineId),
      ),
    });
    const results: {
      quote: IOfferQuote;
      currency: (typeof catalog.currencies)[number];
    }[] = [];
    for (const currency of catalog.currencies) {
      const quote = await calculator.execute({
        ...input,
        currencyId: currency.id,
      });
      results.push({ quote, currency });
    }
    return results;
  }

  async purchaseTerms(input: IOfferQuoteInput, includeAmount: boolean) {
    if (includeAmount) {
      const quote = await this.quote(input);
      if (quote.amount === null || quote.issues.length) {
        throw new Error(
          "Conflict error. " +
            (quote.issues[0]?.message ?? "Offer is unavailable"),
        );
      }
      return {
        amount: Number(quote.amount),
        type: quote.subscriptionInterval ? "subscription" : "one_off",
        interval: quote.subscriptionInterval,
      };
    }
    const catalog = await this.catalog.catalog(input.offerId);
    const offer = catalog.offers.get(input.offerId);
    const product = offer && catalog.products.get(offer.productId);
    if (catalog.bankOfferIds?.has(input.offerId)) {
      throw new Error(
        "Conflict error. Use a bank quote to settle this service",
      );
    }
    if (!product) {
      throw new Error("Not Found error. Retail product is unavailable");
    }
    const interval =
      product.type === "subscription"
        ? productSubscriptionInterval(catalog, product.id)
        : undefined;
    if (product.type === "subscription" && !interval) {
      throw new Error("Validation error. Invalid subscription interval");
    }
    return { amount: 0, type: product.type, interval };
  }

  async offersForProduct(props: {
    productId: string;
    storeId?: string;
    configurationKey?: string;
  }) {
    const filters = [
      { column: "productId", method: "eq" as const, value: props.productId },
      { column: "variant", method: "eq" as const, value: "default" },
    ];
    if (props.storeId) {
      filters.push({ column: "storeId", method: "eq", value: props.storeId });
    }
    if (props.configurationKey !== undefined) {
      filters.push({
        column: "configurationKey",
        method: "eq",
        value: props.configurationKey,
      });
    }
    const offers = await this.find({ params: { filters: { and: filters } } });
    const instruments = new Set(
      await this.bankOfferIds(offers.map((offer) => offer.id)),
    );
    return offers.filter((offer) => !instruments.has(offer.id));
  }
}
