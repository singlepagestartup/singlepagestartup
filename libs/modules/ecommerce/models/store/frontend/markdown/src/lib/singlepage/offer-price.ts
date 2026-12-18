import type {
  IContentReadContext,
  IContentRecord,
} from "@sps/shared-frontend-api";
import { api as currencyApi } from "@sps/billing/models/currency/sdk/server";
import { subscriptionIntervalLabel } from "@sps/ecommerce/models/order/sdk/model";
import {
  selectStoreOfferForProduct,
  type IModel as IOffer,
  type IOfferQuote,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { api as offerApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";
import { content as storeContent } from "@sps/ecommerce/models/store/frontend/markdown";

interface IOfferScope {
  storeId?: string;
  offerId?: string;
  allStores?: boolean;
  fallbackToAttributePrice?: boolean;
}

const limit = 100;

function currencyLabel(currency: IContentRecord) {
  return typeof currency.slug === "string" && currency.slug.trim()
    ? currency.slug.trim().toUpperCase()
    : undefined;
}

function quoteMatches(quote: IOfferQuote, offer: IOffer, currencyId: string) {
  return (
    quote.offerId === offer.id &&
    quote.productId === offer.productId &&
    quote.storeId === offer.storeId &&
    quote.quantity === 1 &&
    quote.currencyId === currencyId &&
    Array.isArray(quote.currencyIds) &&
    Array.isArray(quote.charges)
  );
}

async function quotePrice(context: IContentReadContext, offer: IOffer) {
  const language = context.language;
  const labels =
    language === "ru"
      ? {
          price: "Цена",
          unavailable: "Цена недоступна",
          metered: "Оплата в USD по расходу модели",
          outOfStock: "Нет в наличии",
          inStock: "В наличии",
        }
      : {
          price: "Price",
          unavailable: "Price unavailable",
          metered: "Usage billed in USD",
          outOfStock: "Out of stock",
          inStock: "In stock",
        };

  let currencyId = "";
  let quote = await context.read("ecommerce", offerApi.quote, {
    offerId: offer.id,
    quantity: 1,
    currencyId,
  });
  if (!quote) return [];
  if (!quoteMatches(quote, offer, currencyId)) {
    throw new Error("Unexpected public offer quote");
  }
  // Match the catalog price reader's first available currency, without taking
  // currency or cart selections from the account or browser.
  currencyId = quote.currencyIds[0] ?? "";
  if (currencyId) {
    quote = await context.read("ecommerce", offerApi.quote, {
      offerId: offer.id,
      quantity: 1,
      currencyId,
    });
    if (!quote) return [];
    if (
      !quoteMatches(quote, offer, currencyId) ||
      !quote.currencyIds.includes(currencyId)
    ) {
      throw new Error("Unexpected public offer quote");
    }
  }

  const availability =
    quote.availableQuantity === 0
      ? labels.outOfStock
      : typeof quote.availableQuantity === "number" &&
          quote.availableQuantity > 0
        ? labels.inStock
        : undefined;
  if (quote.workMetered) {
    return [labels.metered, ...(availability ? [availability] : [])];
  }

  const charge = quote.charges.find(
    (entry) =>
      entry.role === "product" &&
      entry.offerId === offer.id &&
      entry.productId === offer.productId &&
      entry.storeId === offer.storeId &&
      entry.quantity === 1,
  );
  let price = labels.unavailable;
  if (currencyId && charge && /^\d+(?:\.\d+)?$/.test(charge.amount)) {
    const currencies = await context.find(currencyApi.find, {
      module: "billing",
      variants: ["default"],
      params: {
        filters: {
          and: [{ column: "id", method: "eq", value: currencyId }],
        },
      },
      limit: 1,
    });
    const currency = currencies.find(({ id }) => id === currencyId);
    const code = currency && currencyLabel(currency);
    if (code) {
      const amount = charge.amount.replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1");
      const interval = subscriptionIntervalLabel(
        quote.subscriptionInterval,
        language,
      );
      price = `${labels.price}: ${amount} ${code}${interval ? ` (${interval})` : ""}`;
    }
  }
  return [price, ...(availability ? [availability] : [])];
}

/** Publish the anonymous, one-unit Store quote selected by the catalog UI. */
export async function publishOfferPrice(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
  scope: IOfferScope = {},
) {
  const result = { publicPrice: [] as string[] };
  if (
    product.variant !== "default" ||
    typeof product.kind !== "string" ||
    !storeContent.api
  ) {
    return result;
  }

  const offers = await context.find(offerApi.find, {
    module: "ecommerce",
    variants: ["default"],
    params: {
      filters: {
        and: [
          { column: "productId", method: "eq", value: product.id },
          { column: "variant", method: "eq", value: "default" },
          ...(scope.storeId
            ? [{ column: "storeId", method: "eq", value: scope.storeId }]
            : []),
          ...(scope.offerId
            ? [{ column: "id", method: "eq", value: scope.offerId }]
            : []),
        ],
      },
      orderBy: {
        and: [
          { column: "createdAt", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    limit,
  });
  const candidates = offers.filter(
    (offer) =>
      offer.productId === product.id &&
      typeof offer.storeId === "string" &&
      (!scope.storeId || scope.storeId === offer.storeId),
  ) as unknown as IOffer[];
  const storeIds = scope.allStores
    ? [...new Set(candidates.map(({ storeId }) => storeId))]
    : [scope.storeId];
  const selected = storeIds.flatMap((storeId) => {
    const offer = selectStoreOfferForProduct({
      offers: candidates,
      product: { id: product.id, kind: product.kind as string },
      storeId,
      offerId: scope.offerId,
    });
    return offer ? [offer] : [];
  });
  if (!selected.length) {
    if (!candidates.length && scope.fallbackToAttributePrice) return undefined;
    result.publicPrice.push(
      context.language === "ru" ? "Цена недоступна" : "Price unavailable",
    );
    return result;
  }
  const stores = await context.find(storeContent.api.find, {
    module: "ecommerce",
    variants: Object.keys(storeContent.variants),
    params: {
      filters: {
        and: [
          {
            column: "id",
            method: "inArray",
            value: selected.map(({ storeId }) => storeId),
          },
        ],
      },
    },
    limit: selected.length,
  });
  for (const offer of selected) {
    const store = stores.find(({ id }) => id === offer.storeId);
    const policy = store && storeContent.variants[store.variant];
    if (!store || !policy || policy.visible?.(store) === false) continue;
    const blocks = await quotePrice(context, offer);
    result.publicPrice.push(...blocks);
    const title = store.title as Record<string, unknown> | undefined;
    const label = title?.[context.language] || title?.en || store.slug;
    if (blocks.length && typeof label === "string" && label.trim()) {
      result.publicPrice.push(label);
    }
  }
  return result;
}

export function publishStorePrices(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
) {
  return publishOfferPrice(context, product, {
    allStores: true,
    fallbackToAttributePrice: true,
  });
}

export function publishCatalogPrice(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
) {
  return publishOfferPrice(context, product, {
    fallbackToAttributePrice: true,
  });
}
