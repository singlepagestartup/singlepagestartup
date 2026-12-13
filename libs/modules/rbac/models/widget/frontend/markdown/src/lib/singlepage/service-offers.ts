import type {
  IContentChildRef,
  IContentReadContext,
} from "@sps/shared-frontend-api";
import { content as productContent } from "@sps/ecommerce/models/product/frontend/markdown";
import { content as storeContent } from "@sps/ecommerce/models/store/frontend/markdown";
import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";
import { isOpenStandaloneStoreOffer } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { api as offerApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";

const productSource = "ecommerce/models/product";
const pageSize = 100;

async function productIds(context: IContentReadContext, productId?: string) {
  if (
    !storeContent.api ||
    (!storeContent.variants.primary && !storeContent.variants.default)
  ) {
    return [];
  }
  const stores = await context.find(storeContent.api.find, {
    module: "ecommerce",
    params: primaryStoreParams,
    variants: ["primary", "default"],
    limit: primaryStoreParams.limit,
  });
  const store = selectPrimaryStore(stores);
  if (
    !store ||
    !storeContent.variants[store.variant] ||
    storeContent.variants[store.variant]?.visible?.(store) === false
  ) {
    return [];
  }

  // An offer qualifies a guest service lookup without becoming a graph target.
  const offers = await context.find(offerApi.find, {
    module: "ecommerce",
    params: {
      filters: {
        and: [
          { column: "storeId", method: "eq", value: store.id },
          { column: "variant", method: "eq", value: "default" },
          ...(productId
            ? [{ column: "productId", method: "eq" as const, value: productId }]
            : []),
        ],
      },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    variants: ["default"],
    limit: pageSize,
  });
  const selected = new Set<string>();
  for (const offer of offers) {
    if (
      offer.storeId === store.id &&
      typeof offer.productId === "string" &&
      (!productId || offer.productId === productId) &&
      isOpenStandaloneStoreOffer(offer.settings)
    ) {
      selected.add(offer.productId);
    }
  }
  return [...selected];
}

export async function serviceList(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  if (!productContent.api || !productContent.variants.default?.card) {
    return [];
  }
  const ids = await productIds(context);
  if (!ids.length) {
    return [];
  }

  const products = await context.find(productContent.api.find, {
    module: "ecommerce",
    params: {
      filters: {
        and: [
          { column: "id", method: "inArray", value: ids },
          { column: "kind", method: "eq", value: "service" },
        ],
      },
    },
    variants: ["default"],
    limit: ids.length,
  });
  const services = new Set(
    products
      .filter(
        (row) =>
          row.kind === "service" &&
          row.variant === "default" &&
          productContent.variants.default?.visible?.(row) !== false,
      )
      .map(({ id }) => id),
  );
  return ids
    .filter((id) => services.has(id))
    .map((id) => ({
      source: productSource,
      id,
      view: "card",
      linkPath: context.pathname,
    }));
}

export async function serviceDetail(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const product = context.routeRecord(productSource);
  const variant = productContent.variants.default;
  if (
    !variant ||
    product?.kind !== "service" ||
    product.variant !== "default" ||
    variant.visible?.(product) === false
  ) {
    return [];
  }
  const ids = await productIds(context, product.id);
  return ids.length ? [{ source: productSource, id: product.id }] : [];
}
