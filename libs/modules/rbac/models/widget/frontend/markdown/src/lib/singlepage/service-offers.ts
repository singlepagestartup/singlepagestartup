import type {
  IContentChildRef,
  IContentReadContext,
  IContentRecord,
} from "@sps/shared-frontend-api";
import { content as ecommerceModuleProductContent } from "@sps/ecommerce/models/product/frontend/markdown";
import { content as ecommerceModuleStoreContent } from "@sps/ecommerce/models/store/frontend/markdown";
import { publishOfferPrice } from "@sps/ecommerce/models/store/frontend/markdown/src/lib/singlepage/offer-price";
import {
  primaryStoreParams,
  selectPrimaryStore,
} from "@sps/ecommerce/models/store/sdk/model";
import {
  isOpenStandaloneStoreOffer,
  selectStoreOfferForProduct,
  type IModel as IOffer,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { api as ecommerceModuleStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products/sdk/server";

const productSource = "ecommerce/models/product";
const pageSize = 100;

async function serviceCatalog(
  context: IContentReadContext,
  productId?: string,
) {
  if (
    !ecommerceModuleStoreContent.api ||
    (!ecommerceModuleStoreContent.variants.primary &&
      !ecommerceModuleStoreContent.variants.default)
  ) {
    return undefined;
  }
  const stores = await context.find(ecommerceModuleStoreContent.api.find, {
    module: "ecommerce",
    params: primaryStoreParams,
    variants: ["primary", "default"],
    limit: primaryStoreParams.limit,
  });
  const store = selectPrimaryStore(stores);
  if (
    !store ||
    !ecommerceModuleStoreContent.variants[store.variant] ||
    ecommerceModuleStoreContent.variants[store.variant]?.visible?.(store) ===
      false
  ) {
    return undefined;
  }

  // An offer qualifies a guest service lookup without becoming a graph target.
  const offers = await context.find(ecommerceModuleStoresToProductsApi.find, {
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
  const open = offers.filter(
    (offer) =>
      offer.storeId === store.id &&
      typeof offer.productId === "string" &&
      (!productId || offer.productId === productId) &&
      isOpenStandaloneStoreOffer(offer.settings),
  ) as unknown as IOffer[];
  return {
    ids: [...new Set(open.map(({ productId }) => productId))],
    storeId: store.id,
    offers: open,
  };
}

export async function serviceList(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  if (
    !ecommerceModuleProductContent.api ||
    !ecommerceModuleProductContent.variants.default?.card
  ) {
    return [];
  }
  const catalog = await serviceCatalog(context);
  if (!catalog?.ids.length) {
    return [];
  }

  const { ids, storeId, offers } = catalog;
  const products = await context.find(ecommerceModuleProductContent.api.find, {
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
          ecommerceModuleProductContent.variants.default?.visible?.(row) !==
            false,
      )
      .map(({ id }) => id),
  );
  return ids
    .filter((id) => services.has(id))
    .flatMap((id) => {
      const offer = selectStoreOfferForProduct({
        offers,
        product: { id, kind: "service" },
        storeId,
      });
      if (!offer) return [];
      return [
        {
          source: productSource,
          id,
          view: "card",
          linkPath: context.pathname,
          project: (
            readContext: IContentReadContext,
            row: Readonly<IContentRecord>,
          ) =>
            publishOfferPrice(readContext, row, { storeId, offerId: offer.id }),
        },
      ];
    });
}

export async function serviceDetail(
  context: IContentReadContext,
): Promise<IContentChildRef[]> {
  const product = context.routeRecord(productSource);
  const variant = ecommerceModuleProductContent.variants.default;
  if (
    !variant ||
    product?.kind !== "service" ||
    product.variant !== "default" ||
    variant.visible?.(product) === false
  ) {
    return [];
  }
  const catalog = await serviceCatalog(context, product.id);
  if (!catalog?.ids.length) return [];
  const offer = selectStoreOfferForProduct({
    offers: catalog.offers,
    product: { id: product.id, kind: "service" },
    storeId: catalog.storeId,
  });
  if (!offer) return [];
  return [
    {
      source: productSource,
      id: product.id,
      project: (readContext, row) =>
        publishOfferPrice(readContext, row, {
          storeId: catalog.storeId,
          offerId: offer.id,
        }),
    },
  ];
}
