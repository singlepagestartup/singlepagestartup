export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/ecommerce/models/store/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/ecommerce/stores";
export const storefrontStorePath = "/ecommerce/stores";
export const variants = [
  "header-default",
  "hidden",
  "default",
  "primary",
  "delivery",
  "service",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

/** Read at most two candidates: an explicit primary sorts before ordinary stores. */
export const primaryStoreParams = {
  filters: {
    and: [
      {
        column: "variant",
        method: "inArray" as const,
        value: ["primary", "default"],
      },
    ],
  },
  orderBy: { and: [{ column: "variant", method: "desc" as const }] },
  limit: 2,
};

export function selectPrimaryStore<T extends { variant: string }>(
  stores: readonly T[],
) {
  const primary = stores.find((store) => store.variant === "primary");
  if (primary) return primary;
  const ordinary = stores.filter((store) => store.variant === "default");
  return ordinary.length === 1 ? ordinary[0] : undefined;
}

export interface IStorefrontCatalogProduct {
  productId: string;
  offerId: string;
  slug: string;
  kind: string;
  title: Record<string, string | undefined>;
  description?: Record<string, string | undefined>;
}
export interface IStoreProducts {
  storeId: string;
  products: IStorefrontCatalogProduct[];
}
export function storeProductsPath(storeId: string) {
  return `${route}/${encodeURIComponent(storeId)}/products`;
}

export interface IStoreProductsRequest {
  storeId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
