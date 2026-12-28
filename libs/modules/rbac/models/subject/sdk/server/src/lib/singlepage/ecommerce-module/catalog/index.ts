import type { z } from "zod";
import type {
  catalogStoreCreate,
  catalogStoreUpdate,
  catalogProductUpdate,
  catalogOfferCreate,
  catalogOfferUpdate,
  catalogOfferLinkCreate,
  catalogOfferLinkUpdate,
  catalogAttributeUpdate,
  catalogStoreAttributeCreate,
  catalogStoreAttributeUpdate,
  catalogProductAttributeCreate,
  catalogProductAttributeUpdate,
  catalogOfferAttributeCreate,
  catalogOfferAttributeUpdate,
  catalogAttributeKeyLinkCreate,
  catalogAttributeKeyLinkUpdate,
  catalogAttributeCurrencyCreate,
  catalogAttributeCurrencyUpdate,
  IStoreProductCreateOfferInput,
  ICatalogCreateOfferResult,
  ICatalogSetAttributeInput,
  ICatalogContext,
  ICatalogRecord,
  IStoreProductList,
  IStoreProductDetail,
  IStoreProductUpdate,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";
import {
  route,
  serverHost,
  type IStoreCatalogDirectoryPage,
  type IStoreCatalogDirectoryDetail,
  type IStoreCatalogDirectoryUpdate,
  type IStoreCatalogDirectoryItem,
  type IStoreCatalogDirectoryCreate,
  type TStoreCatalogDirectoryKind,
} from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IAttribute } from "@sps/ecommerce/models/attribute/sdk/model";
import {
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

interface IOptions {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export interface IOfferCreateProps extends IOptions {
  data: IStoreProductCreateOfferInput;
  images?: File[];
}
export interface IAttributeSetProps extends IOptions {
  data: ICatalogSetAttributeInput;
}
export type IOfferCreateResult = ICatalogCreateOfferResult;
export type IAttributeSetResult = IAttribute;
export type IContextProps = IOptions;
export type IContextResult = ICatalogContext;

async function request<T>(
  props: IOptions,
  path: string,
  data: unknown,
  method = "POST",
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  const multipart = data instanceof FormData;
  if (multipart) {
    headers.delete("Content-Type");
  } else {
    headers.set("Content-Type", "application/json");
  }
  const expectedUpdatedAt =
    "expectedUpdatedAt" in props && typeof props.expectedUpdatedAt === "string"
      ? props.expectedUpdatedAt
      : undefined;
  const options: NextRequestOptions = {
    credentials: "include",
    ...props.options,
    method,
    cache: "no-store",
    headers,
    body:
      method === "GET" || method === "DELETE"
        ? undefined
        : multipart
          ? data
          : JSON.stringify({ data, expectedUpdatedAt }),
    next: { ...props.options?.next, revalidate: 0, cache: "no-store" },
  };
  const res = await fetch(
    `${props.host ?? serverHost}${route}/${encodeURIComponent(props.id)}/ecommerce-module/${path}`,
    options,
  );
  const json = await responsePipe<{ data: T }>({ res });
  return transformResponseItem<T>(json);
}
export function offerCreate(
  props: IOfferCreateProps,
): Promise<IOfferCreateResult> {
  if (props.images?.length) {
    const form = new FormData();
    form.set("data", JSON.stringify(props.data));
    for (const image of props.images) {
      form.append("images", image);
    }
    return request(props, "offers", form);
  }
  return request(props, "offers", props.data);
}
export function attributeSet(
  props: IAttributeSetProps,
): Promise<IAttributeSetResult> {
  return request(props, "catalogue-attributes", props.data);
}
export function context(props: IContextProps): Promise<IContextResult> {
  return request(props, "catalogue-context", undefined, "GET");
}

export interface IStoreCreateProps extends IOptions {
  data: z.input<typeof catalogStoreCreate>;
}
export type IStoreCreateResult = ICatalogRecord;
export function storeCreate(
  props: IStoreCreateProps,
): Promise<IStoreCreateResult> {
  return request(props, `stores`, props.data, "POST");
}

export interface IStoreUpdateProps extends IOptions {
  storeId: string;
  data: z.input<typeof catalogStoreUpdate>;
  expectedUpdatedAt?: string;
}
export type IStoreUpdateResult = ICatalogRecord;
export function storeUpdate(
  props: IStoreUpdateProps,
): Promise<IStoreUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}`,
    props.data,
    "PATCH",
  );
}

export interface IStoreDeleteProps extends IOptions {
  storeId: string;
}
export type IStoreDeleteResult = ICatalogRecord;
export function storeDelete(
  props: IStoreDeleteProps,
): Promise<IStoreDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}`,
    undefined,
    "DELETE",
  );
}

export interface IProductUpdateProps extends IOptions {
  productId: string;
  data: z.input<typeof catalogProductUpdate>;
}
export type IProductUpdateResult = ICatalogRecord;
export function productUpdate(
  props: IProductUpdateProps,
): Promise<IProductUpdateResult> {
  return request(
    props,
    `products/${encodeURIComponent(props.productId)}`,
    props.data,
    "PATCH",
  );
}

export interface IProductDeleteProps extends IOptions {
  productId: string;
}
export type IProductDeleteResult = ICatalogRecord;
export function productDelete(
  props: IProductDeleteProps,
): Promise<IProductDeleteResult> {
  return request(
    props,
    `products/${encodeURIComponent(props.productId)}`,
    undefined,
    "DELETE",
  );
}

export interface ICreateStoreOfferRecordProps extends IOptions {
  storeId: string;
  data: z.input<typeof catalogOfferCreate>;
}
export type ICreateStoreOfferRecordResult = ICatalogRecord;
export function createStoreOfferRecord(
  props: ICreateStoreOfferRecordProps,
): Promise<ICreateStoreOfferRecordResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers`,
    props.data,
    "POST",
  );
}

export interface IOfferUpdateProps extends IOptions {
  storeId: string;
  offerId: string;
  data: z.input<typeof catalogOfferUpdate>;
}
export type IOfferUpdateResult = ICatalogRecord;
export function offerUpdate(
  props: IOfferUpdateProps,
): Promise<IOfferUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferDeleteProps extends IOptions {
  storeId: string;
  offerId: string;
}
export type IOfferDeleteResult = ICatalogRecord;
export function offerDelete(
  props: IOfferDeleteProps,
): Promise<IOfferDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}`,
    undefined,
    "DELETE",
  );
}

export interface IOfferLinkCreateProps extends IOptions {
  storeId: string;
  offerId: string;
  data: z.input<typeof catalogOfferLinkCreate>;
}
export type IOfferLinkCreateResult = ICatalogRecord;
export function offerLinkCreate(
  props: IOfferLinkCreateProps,
): Promise<IOfferLinkCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/links`,
    props.data,
    "POST",
  );
}

export interface IOfferLinkUpdateProps extends IOptions {
  storeId: string;
  offerId: string;
  linkId: string;
  data: z.input<typeof catalogOfferLinkUpdate>;
}
export type IOfferLinkUpdateResult = ICatalogRecord;
export function offerLinkUpdate(
  props: IOfferLinkUpdateProps,
): Promise<IOfferLinkUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferLinkDeleteProps extends IOptions {
  storeId: string;
  offerId: string;
  linkId: string;
}
export type IOfferLinkDeleteResult = ICatalogRecord;
export function offerLinkDelete(
  props: IOfferLinkDeleteProps,
): Promise<IOfferLinkDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeUpdateProps extends IOptions {
  storeId: string;
  attributeId: string;
  data: z.input<typeof catalogAttributeUpdate>;
}
export type IAttributeUpdateResult = ICatalogRecord;
export function attributeUpdate(
  props: IAttributeUpdateProps,
): Promise<IAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeDeleteProps extends IOptions {
  storeId: string;
  attributeId: string;
}
export type IAttributeDeleteResult = ICatalogRecord;
export function attributeDelete(
  props: IAttributeDeleteProps,
): Promise<IAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}`,
    undefined,
    "DELETE",
  );
}

export interface IStoreAttributeCreateProps extends IOptions {
  storeId: string;
  data: z.input<typeof catalogStoreAttributeCreate>;
}
export type IStoreAttributeCreateResult = ICatalogRecord;
export function storeAttributeCreate(
  props: IStoreAttributeCreateProps,
): Promise<IStoreAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IStoreAttributeUpdateProps extends IOptions {
  storeId: string;
  linkId: string;
  data: z.input<typeof catalogStoreAttributeUpdate>;
}
export type IStoreAttributeUpdateResult = ICatalogRecord;
export function storeAttributeUpdate(
  props: IStoreAttributeUpdateProps,
): Promise<IStoreAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IStoreAttributeDeleteProps extends IOptions {
  storeId: string;
  linkId: string;
}
export type IStoreAttributeDeleteResult = ICatalogRecord;
export function storeAttributeDelete(
  props: IStoreAttributeDeleteProps,
): Promise<IStoreAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IProductAttributeCreateProps extends IOptions {
  storeId: string;
  productId: string;
  data: z.input<typeof catalogProductAttributeCreate>;
}
export type IProductAttributeCreateResult = ICatalogRecord;
export function productAttributeCreate(
  props: IProductAttributeCreateProps,
): Promise<IProductAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/products/${encodeURIComponent(props.productId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IProductAttributeUpdateProps extends IOptions {
  storeId: string;
  productId: string;
  linkId: string;
  data: z.input<typeof catalogProductAttributeUpdate>;
}
export type IProductAttributeUpdateResult = ICatalogRecord;
export function productAttributeUpdate(
  props: IProductAttributeUpdateProps,
): Promise<IProductAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/products/${encodeURIComponent(props.productId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IProductAttributeDeleteProps extends IOptions {
  storeId: string;
  productId: string;
  linkId: string;
}
export type IProductAttributeDeleteResult = ICatalogRecord;
export function productAttributeDelete(
  props: IProductAttributeDeleteProps,
): Promise<IProductAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/products/${encodeURIComponent(props.productId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IOfferAttributeCreateProps extends IOptions {
  storeId: string;
  offerId: string;
  data: z.input<typeof catalogOfferAttributeCreate>;
}
export type IOfferAttributeCreateResult = ICatalogRecord;
export function offerAttributeCreate(
  props: IOfferAttributeCreateProps,
): Promise<IOfferAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IOfferAttributeUpdateProps extends IOptions {
  storeId: string;
  offerId: string;
  linkId: string;
  data: z.input<typeof catalogOfferAttributeUpdate>;
}
export type IOfferAttributeUpdateResult = ICatalogRecord;
export function offerAttributeUpdate(
  props: IOfferAttributeUpdateProps,
): Promise<IOfferAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferAttributeDeleteProps extends IOptions {
  storeId: string;
  offerId: string;
  linkId: string;
}
export type IOfferAttributeDeleteResult = ICatalogRecord;
export function offerAttributeDelete(
  props: IOfferAttributeDeleteProps,
): Promise<IOfferAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/offers/${encodeURIComponent(props.offerId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeKeyLinkCreateProps extends IOptions {
  storeId: string;
  attributeId: string;
  data: z.input<typeof catalogAttributeKeyLinkCreate>;
}
export type IAttributeKeyLinkCreateResult = ICatalogRecord;
export function attributeKeyLinkCreate(
  props: IAttributeKeyLinkCreateProps,
): Promise<IAttributeKeyLinkCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/keys`,
    props.data,
    "POST",
  );
}

export interface IAttributeKeyLinkUpdateProps extends IOptions {
  storeId: string;
  attributeId: string;
  linkId: string;
  data: z.input<typeof catalogAttributeKeyLinkUpdate>;
}
export type IAttributeKeyLinkUpdateResult = ICatalogRecord;
export function attributeKeyLinkUpdate(
  props: IAttributeKeyLinkUpdateProps,
): Promise<IAttributeKeyLinkUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/keys/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeKeyLinkDeleteProps extends IOptions {
  storeId: string;
  attributeId: string;
  linkId: string;
}
export type IAttributeKeyLinkDeleteResult = ICatalogRecord;
export function attributeKeyLinkDelete(
  props: IAttributeKeyLinkDeleteProps,
): Promise<IAttributeKeyLinkDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/keys/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeCurrencyCreateProps extends IOptions {
  storeId: string;
  attributeId: string;
  data: z.input<typeof catalogAttributeCurrencyCreate>;
}
export type IAttributeCurrencyCreateResult = ICatalogRecord;
export function attributeCurrencyCreate(
  props: IAttributeCurrencyCreateProps,
): Promise<IAttributeCurrencyCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/currencies`,
    props.data,
    "POST",
  );
}

export interface IAttributeCurrencyUpdateProps extends IOptions {
  storeId: string;
  attributeId: string;
  linkId: string;
  data: z.input<typeof catalogAttributeCurrencyUpdate>;
}
export type IAttributeCurrencyUpdateResult = ICatalogRecord;
export function attributeCurrencyUpdate(
  props: IAttributeCurrencyUpdateProps,
): Promise<IAttributeCurrencyUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/currencies/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeCurrencyDeleteProps extends IOptions {
  storeId: string;
  attributeId: string;
  linkId: string;
}
export type IAttributeCurrencyDeleteResult = ICatalogRecord;
export function attributeCurrencyDelete(
  props: IAttributeCurrencyDeleteProps,
): Promise<IAttributeCurrencyDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.storeId)}/attributes/${encodeURIComponent(props.attributeId)}/currencies/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export function storeProductsPath(storeId: string, productId?: string) {
  const list = `stores/${encodeURIComponent(storeId)}/products`;
  return productId ? `${list}/${encodeURIComponent(productId)}` : list;
}

export interface IStoreProductListProps extends IOptions {
  storeId: string;
  offset: number;
  limit?: number;
  search?: string;
}

export interface IStoreProductDetailProps extends IOptions {
  storeId: string;
  productId: string;
  ordersOffset?: number;
}

export interface IStoreProductUpdateProps extends IOptions {
  storeId: string;
  productId: string;
  data: IStoreProductUpdate;
}

export interface IStoreProductImageUploadProps extends IOptions {
  storeId: string;
  productId: string;
  file: File;
}

export const storeProducts = {
  list(props: IStoreProductListProps): Promise<IStoreProductList> {
    const path = storeProductsPath(props.storeId);
    const query = new URLSearchParams({ offset: String(props.offset) });
    if (props.limit !== undefined) {
      query.set("limit", String(props.limit));
    }
    if (props.search) {
      query.set("search", props.search);
    }
    return request(props, `${path}?${query}`, undefined, "GET");
  },
  detail(props: IStoreProductDetailProps): Promise<IStoreProductDetail> {
    const path = storeProductsPath(props.storeId, props.productId);
    const query =
      props.ordersOffset === undefined
        ? ""
        : `?ordersOffset=${props.ordersOffset}`;
    return request(props, `${path}${query}`, undefined, "GET");
  },
  update(props: IStoreProductUpdateProps): Promise<IStoreProductDetail> {
    const path = storeProductsPath(props.storeId, props.productId);
    return request(props, path, props.data, "PATCH");
  },
  uploadImage(
    props: IStoreProductImageUploadProps,
  ): Promise<IStoreProductDetail> {
    const path = storeProductsPath(props.storeId, props.productId);
    const form = new FormData();
    form.set("file", props.file);
    return request(props, `${path}/images`, form);
  },
};

export interface IStoreDirectoryProps extends IOptions {
  storeId: string;
  kind: TStoreCatalogDirectoryKind;
}

export interface IStoreDirectoryListProps extends IStoreDirectoryProps {
  offset: number;
  limit?: number;
  search?: string;
}

export function storeDirectoryPath(
  storeId: string,
  kind: TStoreCatalogDirectoryKind,
) {
  return `stores/${encodeURIComponent(storeId)}/directories/${kind}`;
}

export const storeCatalogDirectories = {
  detail(
    props: IStoreDirectoryProps & { recordId: string },
  ): Promise<IStoreCatalogDirectoryDetail> {
    return request(
      props,
      `${storeDirectoryPath(props.storeId, props.kind)}/${encodeURIComponent(props.recordId)}`,
      undefined,
      "GET",
    );
  },
  update(
    props: IStoreDirectoryProps & {
      recordId: string;
      data: IStoreCatalogDirectoryUpdate;
    },
  ): Promise<IStoreCatalogDirectoryDetail> {
    return request(
      props,
      `${storeDirectoryPath(props.storeId, props.kind)}/${encodeURIComponent(props.recordId)}`,
      props.data,
      "PATCH",
    );
  },
  list(props: IStoreDirectoryListProps): Promise<IStoreCatalogDirectoryPage> {
    const query = new URLSearchParams({ offset: String(props.offset) });
    if (props.limit !== undefined) {
      query.set("limit", String(props.limit));
    }
    if (props.search) {
      query.set("search", props.search);
    }
    return request(
      props,
      `${storeDirectoryPath(props.storeId, props.kind)}?${query}`,
      undefined,
      "GET",
    );
  },
  create(
    props: IStoreDirectoryProps & { data: IStoreCatalogDirectoryCreate },
  ): Promise<IStoreCatalogDirectoryItem> {
    return request(
      props,
      storeDirectoryPath(props.storeId, props.kind),
      props.data,
    );
  },
};
