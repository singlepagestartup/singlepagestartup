import type {
  IContentChildRef,
  IContentReadContext,
} from "@sps/shared-backend-api";
import { api as productApi } from "@sps/ecommerce/models/product/sdk/server";
import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";
import { api as storeApi } from "@sps/ecommerce/models/store/sdk/server";
import { isOpenStandaloneStoreOffer } from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { api as offerApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";

const productSource = "ecommerce/models/product";
const pageSize = 100;

async function productIds(context: IContentReadContext, productId?: string) {
  const stores = await context.find(storeApi.find, {
    module: "ecommerce",
    params: primaryStoreParams,
    variants: ["primary", "default"],
    limit: primaryStoreParams.limit,
  });
  const store = selectPrimaryStore(stores);
  if (!store) {
    return [];
  }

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
  const ids = await productIds(context);
  if (!ids.length) {
    return [];
  }

  const products = await context.find(productApi.find, {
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
        ({ kind, variant }) => kind === "service" && variant === "default",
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
  if (product?.kind !== "service" || product.variant !== "default") {
    return [];
  }
  const ids = await productIds(context, product.id);
  return ids.length ? [{ source: productSource, id: product.id }] : [];
}
