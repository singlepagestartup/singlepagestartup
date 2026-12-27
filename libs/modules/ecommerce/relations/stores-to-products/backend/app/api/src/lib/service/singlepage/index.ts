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

  protected override async beforeLifecycleChange(
    _action: "delete" | "restore" | "destroy",
    record: typeof Table.$inferSelect,
  ) {
    if (await this.repository.hasBankPrice(record.id)) {
      throw new Error(
        "Conflict error. A published bank offer has a price history",
      );
    }
    if (await this.repository.hasAcceptedPayment(record.id)) {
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
    readonly catalog: Pick<Catalog, "catalog" | "addressSuggestionsOffer">,
    @inject(OfferDI.IReservationsService)
    readonly reservations: Pick<ReservationsService, "reservedQuantities">,
  ) {
    super(repository);
  }

  override async update(props: {
    id: string;
    data: Partial<typeof Table.$inferSelect>;
  }) {
    if (
      !props.data.storeId &&
      !props.data.productId &&
      props.data.settings === undefined
    ) {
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
        if (await this.repository.hasAcceptedPayment(offer.id)) {
          throw new Error(
            "Conflict error. An offer used in an accepted payment must keep its store and product",
          );
        }
        if ((await this.repository.bankOfferIds([offer.id])).length)
          throw new Error(
            "Conflict error. A published bank offer must keep its issuing Store and service",
          );
      }
      if (!reassigned && props.data.settings === undefined) {
        return super.update(props);
      }
      const settings = { ...(props.data.settings ?? offer.settings) };
      if (reassigned) {
        settings.managesProduct = false;
      } else if (offer.settings.managesProduct !== undefined) {
        settings.managesProduct = offer.settings.managesProduct;
      } else if (settings.managesProduct === true) {
        // Serialize competing assignments even when they target different offers.
        if (!(await this.module.product.lockRecord(offer.productId))) {
          throw new Error("Conflict error. The product is no longer available");
        }
        const offers = await this.find({
          params: {
            filters: {
              and: [
                { column: "productId", method: "eq", value: offer.productId },
              ],
            },
          },
        });
        if (
          offers.some(
            (row) =>
              row.storeId !== offer.storeId &&
              row.settings.managesProduct === true,
          )
        ) {
          throw new Error("Conflict error. Another store manages this product");
        }
      }
      return super.update({ ...props, data: { ...props.data, settings } });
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
      await this.repository.bankOfferIds(offers.map((offer) => offer.id)),
    );
    return offers.filter((offer) => !instruments.has(offer.id));
  }
}
