import { PRODUCT_TECHNICAL_ATTRIBUTE_SLUGS } from "@sps/shared-utils";
import type {
  IContentReadContext,
  IContentRecord,
} from "@sps/shared-frontend-api";
import { api as attributeKeyApi } from "@sps/ecommerce/models/attribute-key/sdk/server";
import { api as attributeApi } from "@sps/ecommerce/models/attribute/sdk/server";
import { api as keyLinkApi } from "@sps/ecommerce/relations/attribute-keys-to-attributes/sdk/server";
import { api as productLinkApi } from "@sps/ecommerce/relations/products-to-attributes/sdk/server";

const query = {
  module: "ecommerce",
  variants: ["default"],
  limit: 100,
} as const;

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

export async function publishAttributes(
  context: IContentReadContext,
  product: Readonly<IContentRecord>,
) {
  const productLinks = await context.find(productLinkApi.find, {
    ...query,
    params: {
      filters: {
        and: [{ column: "productId", method: "eq", value: product.id }],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
  });
  const ids = relatedIds(
    productLinks.filter(({ productId }) => productId === product.id),
    "attributeId",
  );
  if (!ids.length) {
    return {};
  }

  const [keyLinks, attributes] = await Promise.all([
    context.find(keyLinkApi.find, {
      ...query,
      params: {
        filters: {
          and: [{ column: "attributeId", method: "inArray", value: ids }],
        },
      },
    }),
    context.find(attributeApi.find, {
      ...query,
      params: {
        filters: { and: [{ column: "id", method: "inArray", value: ids }] },
      },
    }),
  ]);
  const keyIds = relatedIds(keyLinks, "attributeKeyId");
  if (!attributes.length || !keyIds.length) {
    return {};
  }
  const keys = await context.find(attributeKeyApi.find, {
    ...query,
    params: {
      filters: {
        and: [
          { column: "id", method: "inArray", value: keyIds },
          { column: "type", method: "eq", value: "feature" },
        ],
      },
    },
  });
  const visibleKeys = new Map(
    keys
      .filter(
        ({ type, slug }) =>
          type === "feature" &&
          typeof slug === "string" &&
          !PRODUCT_TECHNICAL_ATTRIBUTE_SLUGS.includes(slug),
      )
      .map((key) => [key.id, key]),
  );
  const byId = new Map(
    attributes.map((attribute) => [attribute.id, attribute]),
  );
  const pairs = ids.flatMap((id) => {
    const attribute = byId.get(id);
    if (!attribute) {
      return [];
    }
    return keyLinks.flatMap(({ attributeId, attributeKeyId }) => {
      if (attributeId !== id || typeof attributeKeyId !== "string") {
        return [];
      }
      const key = visibleKeys.get(attributeKeyId);
      return key ? [{ key, attribute }] : [];
    });
  });
  const items = pairs.flatMap(({ key, attribute }) => {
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
