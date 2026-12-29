import { type IModel as IArticle } from "@sps/blog/models/article/sdk/model";
import { type IModel as IAccessProduct } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { type IPublicationUpdateInput } from "@sps/rbac/models/subject/sdk/model";

export function filter(fields: Record<string, string | string[]>) {
  return {
    params: {
      filters: {
        and: Object.entries(fields).map(([column, value]) => ({
          column,
          method: Array.isArray(value) ? ("inArray" as const) : ("eq" as const),
          value,
        })),
      },
    },
  };
}

export function localized(value?: Record<string, string | undefined> | null) {
  return { en: value?.en ?? "", ru: value?.ru ?? "" };
}

export function sameText(
  first?: Record<string, string | undefined> | null,
  second?: Record<string, string | undefined> | null,
) {
  return JSON.stringify(localized(first)) === JSON.stringify(localized(second));
}

export function articleSeo(article: IArticle) {
  const seo = article.metadata?.seo as IPublicationUpdateInput["seo"];
  const result: NonNullable<IPublicationUpdateInput["seo"]> = {};
  for (const field of ["title", "description"] as const) {
    for (const locale of ["en", "ru"] as const) {
      const value = seo?.[field]?.[locale];
      if (typeof value === "string" && value.trim())
        result[field] = { ...result[field], [locale]: value };
    }
  }
  return result;
}

export function articleUnavailable(): never {
  throw new Error("Not Found error. Publication is unavailable");
}

export function requestedProductIds(input: IPublicationUpdateInput) {
  if (input.productIds !== undefined) {
    if (input.productId !== undefined) {
      throw new Error("Validation error. Specify access products once");
    }
    return [...new Set(input.productIds)].sort();
  }
  if (input.productId !== undefined) {
    return input.productId === null ? [] : [input.productId];
  }
  return undefined;
}

export function linkedProductIds(links: IAccessProduct[]) {
  return [
    ...new Set(links.map((link) => link.ecommerceModuleProductId)),
  ].sort();
}

export function groupBy<T>(rows: T[], key: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const current = grouped.get(id);
    if (current) current.push(row);
    else grouped.set(id, [row]);
  }
  return grouped;
}
