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
  ICatalogSetAttributeInput,
  ICatalogContext,
  ICatalogRecord,
} from "@sps/rbac/models/subject/sdk/model/src/lib/ecommerce-catalog";
import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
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
export interface IAttributeSetProps extends IOptions {
  data: ICatalogSetAttributeInput;
}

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
  ecommerceModuleStoreId: string;
  data: z.input<typeof catalogStoreUpdate>;
  expectedUpdatedAt?: string;
}
export type IStoreUpdateResult = ICatalogRecord;
export function storeUpdate(
  props: IStoreUpdateProps,
): Promise<IStoreUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}`,
    props.data,
    "PATCH",
  );
}

export interface IStoreDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
}
export type IStoreDeleteResult = ICatalogRecord;
export function storeDelete(
  props: IStoreDeleteProps,
): Promise<IStoreDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}`,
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
  ecommerceModuleStoreId: string;
  data: z.input<typeof catalogOfferCreate>;
}
export type ICreateStoreOfferRecordResult = ICatalogRecord;
export function createStoreOfferRecord(
  props: ICreateStoreOfferRecordProps,
): Promise<ICreateStoreOfferRecordResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers`,
    props.data,
    "POST",
  );
}

export interface IOfferUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  data: z.input<typeof catalogOfferUpdate>;
}
export type IOfferUpdateResult = ICatalogRecord;
export function offerUpdate(
  props: IOfferUpdateProps,
): Promise<IOfferUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
}
export type IOfferDeleteResult = ICatalogRecord;
export function offerDelete(
  props: IOfferDeleteProps,
): Promise<IOfferDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}`,
    undefined,
    "DELETE",
  );
}

export interface IOfferLinkCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  data: z.input<typeof catalogOfferLinkCreate>;
}
export type IOfferLinkCreateResult = ICatalogRecord;
export function offerLinkCreate(
  props: IOfferLinkCreateProps,
): Promise<IOfferLinkCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/links`,
    props.data,
    "POST",
  );
}

export interface IOfferLinkUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  linkId: string;
  data: z.input<typeof catalogOfferLinkUpdate>;
}
export type IOfferLinkUpdateResult = ICatalogRecord;
export function offerLinkUpdate(
  props: IOfferLinkUpdateProps,
): Promise<IOfferLinkUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferLinkDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  linkId: string;
}
export type IOfferLinkDeleteResult = ICatalogRecord;
export function offerLinkDelete(
  props: IOfferLinkDeleteProps,
): Promise<IOfferLinkDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  data: z.input<typeof catalogAttributeUpdate>;
}
export type IAttributeUpdateResult = ICatalogRecord;
export function attributeUpdate(
  props: IAttributeUpdateProps,
): Promise<IAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
}
export type IAttributeDeleteResult = ICatalogRecord;
export function attributeDelete(
  props: IAttributeDeleteProps,
): Promise<IAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}`,
    undefined,
    "DELETE",
  );
}

export interface IStoreAttributeCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  data: z.input<typeof catalogStoreAttributeCreate>;
}
export type IStoreAttributeCreateResult = ICatalogRecord;
export function storeAttributeCreate(
  props: IStoreAttributeCreateProps,
): Promise<IStoreAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IStoreAttributeUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  linkId: string;
  data: z.input<typeof catalogStoreAttributeUpdate>;
}
export type IStoreAttributeUpdateResult = ICatalogRecord;
export function storeAttributeUpdate(
  props: IStoreAttributeUpdateProps,
): Promise<IStoreAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IStoreAttributeDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  linkId: string;
}
export type IStoreAttributeDeleteResult = ICatalogRecord;
export function storeAttributeDelete(
  props: IStoreAttributeDeleteProps,
): Promise<IStoreAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IProductAttributeCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleProductId: string;
  data: z.input<typeof catalogProductAttributeCreate>;
}
export type IProductAttributeCreateResult = ICatalogRecord;
export function productAttributeCreate(
  props: IProductAttributeCreateProps,
): Promise<IProductAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/products/${encodeURIComponent(props.ecommerceModuleProductId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IProductAttributeUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleProductId: string;
  linkId: string;
  data: z.input<typeof catalogProductAttributeUpdate>;
}
export type IProductAttributeUpdateResult = ICatalogRecord;
export function productAttributeUpdate(
  props: IProductAttributeUpdateProps,
): Promise<IProductAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/products/${encodeURIComponent(props.ecommerceModuleProductId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IProductAttributeDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleProductId: string;
  linkId: string;
}
export type IProductAttributeDeleteResult = ICatalogRecord;
export function productAttributeDelete(
  props: IProductAttributeDeleteProps,
): Promise<IProductAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/products/${encodeURIComponent(props.ecommerceModuleProductId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IOfferAttributeCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  data: z.input<typeof catalogOfferAttributeCreate>;
}
export type IOfferAttributeCreateResult = ICatalogRecord;
export function offerAttributeCreate(
  props: IOfferAttributeCreateProps,
): Promise<IOfferAttributeCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/attribute-links`,
    props.data,
    "POST",
  );
}

export interface IOfferAttributeUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  linkId: string;
  data: z.input<typeof catalogOfferAttributeUpdate>;
}
export type IOfferAttributeUpdateResult = ICatalogRecord;
export function offerAttributeUpdate(
  props: IOfferAttributeUpdateProps,
): Promise<IOfferAttributeUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IOfferAttributeDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  linkId: string;
}
export type IOfferAttributeDeleteResult = ICatalogRecord;
export function offerAttributeDelete(
  props: IOfferAttributeDeleteProps,
): Promise<IOfferAttributeDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/attribute-links/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeKeyLinkCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  data: z.input<typeof catalogAttributeKeyLinkCreate>;
}
export type IAttributeKeyLinkCreateResult = ICatalogRecord;
export function attributeKeyLinkCreate(
  props: IAttributeKeyLinkCreateProps,
): Promise<IAttributeKeyLinkCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/keys`,
    props.data,
    "POST",
  );
}

export interface IAttributeKeyLinkUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  linkId: string;
  data: z.input<typeof catalogAttributeKeyLinkUpdate>;
}
export type IAttributeKeyLinkUpdateResult = ICatalogRecord;
export function attributeKeyLinkUpdate(
  props: IAttributeKeyLinkUpdateProps,
): Promise<IAttributeKeyLinkUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/keys/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeKeyLinkDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  linkId: string;
}
export type IAttributeKeyLinkDeleteResult = ICatalogRecord;
export function attributeKeyLinkDelete(
  props: IAttributeKeyLinkDeleteProps,
): Promise<IAttributeKeyLinkDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/keys/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}

export interface IAttributeCurrencyCreateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  data: z.input<typeof catalogAttributeCurrencyCreate>;
}
export type IAttributeCurrencyCreateResult = ICatalogRecord;
export function attributeCurrencyCreate(
  props: IAttributeCurrencyCreateProps,
): Promise<IAttributeCurrencyCreateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/currencies`,
    props.data,
    "POST",
  );
}

export interface IAttributeCurrencyUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  linkId: string;
  data: z.input<typeof catalogAttributeCurrencyUpdate>;
}
export type IAttributeCurrencyUpdateResult = ICatalogRecord;
export function attributeCurrencyUpdate(
  props: IAttributeCurrencyUpdateProps,
): Promise<IAttributeCurrencyUpdateResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/currencies/${encodeURIComponent(props.linkId)}`,
    props.data,
    "PATCH",
  );
}

export interface IAttributeCurrencyDeleteProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleAttributeId: string;
  linkId: string;
}
export type IAttributeCurrencyDeleteResult = ICatalogRecord;
export function attributeCurrencyDelete(
  props: IAttributeCurrencyDeleteProps,
): Promise<IAttributeCurrencyDeleteResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes/${encodeURIComponent(props.ecommerceModuleAttributeId)}/currencies/${encodeURIComponent(props.linkId)}`,
    undefined,
    "DELETE",
  );
}
