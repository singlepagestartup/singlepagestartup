import { PRODUCT_TECHNICAL_ATTRIBUTE_SLUGS } from "@sps/shared-utils";
import type {
  IContentReadContext,
  IContentRecord,
  IContentSdk,
} from "@sps/shared-frontend-api";
import { api as attributeKeyApi } from "@sps/ecommerce/models/attribute-key/sdk/server";
import { api as attributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as attributeKeysToAttributesApi } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/server";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/server";
import { api as attributesToBillingModuleCurrenciesApi } from "@sps/ecommerce/relations/attributes-to-billing-module-currencies/sdk/server";
import { api as productsToAttributesApi } from "@sps/ecommerce/relations/products-to-attributes/sdk/server";

const query = {
  module: "ecommerce",
  variants: ["default"],
  limit: 100,
  paginate: true,
} as const;

const productSource = "ecommerce/models/product";
// Bound each group of related IDs independently of the source page size.
const batchSize = 20;

interface IAttributePair {
  key: IContentRecord;
  attribute: IContentRecord;
}

function productBatch(context: IContentReadContext, productId: string) {
  const ids = context.publicRecordIds?.(productSource) ?? [];
  const index = ids.indexOf(productId);
  if (index < 0) return [productId];
  const start = Math.floor(index / batchSize) * batchSize;
  return ids.slice(start, start + batchSize);
}

async function recordsByIds(
  context: IContentReadContext,
  read: IContentSdk["find"],
  column: string,
  ids: readonly string[],
  types?: readonly string[],
  module = "ecommerce",
) {
  const result: IContentRecord[] = [];
  for (let offset = 0; offset < ids.length; offset += batchSize) {
    result.push(
      ...(await context.find(read, {
        ...query,
        module,
        params: {
          filters: {
            and: [
              {
                column,
                method: "inArray",
                value: ids.slice(offset, offset + batchSize),
              },
              ...(types
                ? [{ column: "type", method: "inArray", value: types }]
                : []),
            ],
          },
          orderBy: { and: [{ column: "id", method: "asc" }] },
        },
      })),
    );
  }
  return result;
}

function relatedIds(rows: readonly IContentRecord[], field: string) {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = row[field];
    if (typeof id === "string") {
      ids.add(id);
    }
  }
  return [...ids];
}

function localizedText(data: unknown, language: string) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return undefined;
  }
  const values = data as Record<string, unknown>;
  const value = values[language] || values.en;
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function attributeValue(
  attribute: IContentRecord,
  field: unknown,
  language: string,
) {
  switch (field) {
    case "string":
      return localizedText(attribute.string, language);
    case "number": {
      const value = attribute.number;
      if (typeof value !== "string" && typeof value !== "number") {
        return undefined;
      }
      return String(value).trim() && Number.isFinite(Number(value))
        ? String(value)
        : undefined;
    }
    case "boolean":
      if (attribute.boolean === true) {
        return language === "ru" ? "Да" : "Yes";
      }
      if (attribute.boolean === false) {
        return language === "ru" ? "Нет" : "No";
      }
      return undefined;
    case "date":
    case "datetime": {
      const value = attribute[field];
      if (typeof value !== "string" && !(value instanceof Date)) {
        return undefined;
      }
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return undefined;
      }
      const iso = date.toISOString();
      return field === "date" ? iso.slice(0, 10) : iso;
    }
    default:
      return undefined;
  }
}

async function attributePairs(
  context: IContentReadContext,
  productIds: readonly string[],
  types: string[],
) {
  const byProduct = new Map<string, IAttributePair[]>();
  const productsToAttributes = (
    await context.find(productsToAttributesApi.find, {
      ...query,
      params: {
        filters: {
          and: [{ column: "productId", method: "inArray", value: productIds }],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    })
  ).filter(
    ({ productId }) =>
      typeof productId === "string" && productIds.includes(productId),
  );
  const ids = relatedIds(productsToAttributes, "attributeId");
  if (!ids.length) return byProduct;

  const [attributeKeysToAttributes, attributes] = await Promise.all([
    recordsByIds(
      context,
      attributeKeysToAttributesApi.find,
      "attributeId",
      ids,
    ),
    recordsByIds(context, attributeApi.find, "id", ids),
  ]);
  const keyIds = relatedIds(attributeKeysToAttributes, "attributeKeyId");
  if (!attributes.length || !keyIds.length) return byProduct;
  const keys = await recordsByIds(
    context,
    attributeKeyApi.find,
    "id",
    keyIds,
    types,
  );
  const visibleKeys = new Map(
    keys
      .filter(
        ({ type, slug }) =>
          typeof type === "string" &&
          types.includes(type) &&
          typeof slug === "string" &&
          !PRODUCT_TECHNICAL_ATTRIBUTE_SLUGS.includes(slug),
      )
      .map((key) => [key.id, key]),
  );
  const byId = new Map(
    attributes.map((attribute) => [attribute.id, attribute]),
  );
  for (const productId of productIds) {
    const productAttributeIds = relatedIds(
      productsToAttributes.filter((link) => link.productId === productId),
      "attributeId",
    );
    byProduct.set(
      productId,
      productAttributeIds.flatMap((id) => {
        const attribute = byId.get(id);
        if (!attribute) return [];
        return attributeKeysToAttributes.flatMap(
          ({ attributeId, attributeKeyId }) => {
            if (attributeId !== id || typeof attributeKeyId !== "string")
              return [];
            const key = visibleKeys.get(attributeKeyId);
            return key ? [{ key, attribute }] : [];
          },
        );
      }),
    );
  }
  return byProduct;
}

function featureProjection(
  context: IContentReadContext,
  pairs: readonly IAttributePair[],
) {
  const items = pairs.flatMap(({ key, attribute }) => {
    if (key.type !== "feature") {
      return [];
    }
    const title = localizedText(key.title, context.language);
    const value = attributeValue(attribute, key.field, context.language);
    if (!title || !value) {
      return [];
    }
    return [
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: title + ": " + value }],
          },
        ],
      },
    ];
  });
  return { attributes: { type: "bulletList", content: items } };
}

async function priceProjection(
  context: IContentReadContext,
  pairsByProduct: ReadonlyMap<string, IAttributePair[]>,
  productId: string,
) {
  const isPrice = ({ key, attribute }: IAttributePair) =>
    key.type === "price" &&
    key.slug === "price" &&
    key.field === "number" &&
    /^(?:\d+)(?:\.\d+)?$/.test(String(attribute.number));
  const prices = (pairsByProduct.get(productId) ?? []).filter(isPrice);
  if (!prices.length) return { priceLines: [] };

  // Include all prices in the same loaded product batch. Each card
  // projects only its own pair and the context reuses these guest reads.
  const ids = [
    ...new Set(
      [...pairsByProduct.values()]
        .flat()
        .filter(isPrice)
        .map(({ attribute }) => attribute.id),
    ),
  ];
  const attributesToBillingModuleCurrencies = await recordsByIds(
    context,
    attributesToBillingModuleCurrenciesApi.find,
    "attributeId",
    ids,
  );
  const currencyIds = relatedIds(
    attributesToBillingModuleCurrencies,
    "billingModuleCurrencyId",
  );
  if (!currencyIds.length) return { priceLines: [] };
  const currencies = await recordsByIds(
    context,
    billingModuleCurrencyApi.find,
    "id",
    currencyIds,
    undefined,
    "billing",
  );
  const priceLines = prices.flatMap(({ key, attribute }) => {
    const matches = attributesToBillingModuleCurrencies.filter(
      ({ attributeId }) => attributeId === attribute.id,
    );
    // An ambiguous or unlinked numeric attribute does not establish a price.
    if (matches.length !== 1) return [];
    const currency = currencies.find(
      ({ id }) => id === matches[0].billingModuleCurrencyId,
    );
    if (!currency || typeof currency.slug !== "string" || !currency.slug.trim())
      return [];
    const title =
      localizedText(key.title, context.language) ||
      (context.language === "ru" ? "Цена" : "Price");
    const amount = String(attribute.number).replace(
      /(\.\d*?[1-9])0+$|\.0+$/,
      "$1",
    );
    return [`${title}: ${amount} ${currency.slug.trim().toUpperCase()}`];
  });
  return { priceLines };
}

export async function publishAttributes(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
) {
  const pairs = await attributePairs(context, [product.id], ["feature"]);
  return featureProjection(context, pairs.get(product.id) ?? []);
}

export async function publishAttributePrices(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
) {
  return priceProjection(
    context,
    await attributePairs(context, productBatch(context, product.id), ["price"]),
    product.id,
  );
}
