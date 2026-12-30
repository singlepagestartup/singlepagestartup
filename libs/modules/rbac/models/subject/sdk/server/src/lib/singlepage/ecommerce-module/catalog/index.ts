import {
  route,
  serverHost,
  type ICatalogContext,
  type ICatalogAttributeResult,
  type ICatalogStoreResult,
  type ICatalogProductResult,
  type ICatalogOfferResult,
  type ICatalogOfferLinkResult,
  type ICatalogStoreAttributeResult,
  type ICatalogProductAttributeResult,
  type ICatalogOfferAttributeResult,
  type ICatalogAttributeKeyLinkResult,
  type ICatalogAttributeCurrencyResult,
  type ICatalogAttributeValueInput,
  type ICatalogStoreCreateInput,
  type ICatalogStoreUpdateInput,
  type ICatalogProductUpdateInput,
  type ICatalogOfferCreateInput,
  type ICatalogOfferUpdateInput,
  type ICatalogOfferLinkCreateInput,
  type ICatalogOfferLinkUpdateInput,
  type ICatalogAttributeUpdateInput,
  type ICatalogStoreAttributeCreateInput,
  type ICatalogStoreAttributeUpdateInput,
  type ICatalogProductAttributeCreateInput,
  type ICatalogProductAttributeUpdateInput,
  type ICatalogOfferAttributeCreateInput,
  type ICatalogOfferAttributeUpdateInput,
  type ICatalogAttributeKeyLinkCreateInput,
  type ICatalogAttributeKeyLinkUpdateInput,
  type ICatalogAttributeCurrencyCreateInput,
  type ICatalogAttributeCurrencyUpdateInput,
} from "@sps/rbac/models/subject/sdk/model";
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
export interface IStoreAttributeSetProps extends IOptions {
  ecommerceModuleStoreId: string;
  data: ICatalogAttributeValueInput;
}
export interface IStoreAttributeSetResult extends ICatalogAttributeResult {}
export function storeAttributeSet(
  props: IStoreAttributeSetProps,
): Promise<IStoreAttributeSetResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/attributes`,
    props.data,
  );
}

export interface IProductAttributeSetProps extends IOptions {
  ecommerceModuleProductId: string;
  data: ICatalogAttributeValueInput;
}
export interface IProductAttributeSetResult extends ICatalogAttributeResult {}
export function productAttributeSet(
  props: IProductAttributeSetProps,
): Promise<IProductAttributeSetResult> {
  return request(
    props,
    `products/${encodeURIComponent(props.ecommerceModuleProductId)}/attributes`,
    props.data,
  );
}

export interface IOfferAttributeSetProps extends IOptions {
  ecommerceModuleStoreId: string;
  ecommerceModuleOfferId: string;
  data: ICatalogAttributeValueInput;
}
export interface IOfferAttributeSetResult extends ICatalogAttributeResult {}
export function offerAttributeSet(
  props: IOfferAttributeSetProps,
): Promise<IOfferAttributeSetResult> {
  return request(
    props,
    `stores/${encodeURIComponent(props.ecommerceModuleStoreId)}/offers/${encodeURIComponent(props.ecommerceModuleOfferId)}/attributes`,
    props.data,
  );
}

export function context(props: IContextProps): Promise<IContextResult> {
  return request(props, "catalogue-context", undefined, "GET");
}

export interface IStoreCreateProps extends IOptions {
  data: ICatalogStoreCreateInput;
}
export interface IStoreCreateResult extends ICatalogStoreResult {}
export function storeCreate(
  props: IStoreCreateProps,
): Promise<IStoreCreateResult> {
  return request(props, `stores`, props.data, "POST");
}

export interface IStoreUpdateProps extends IOptions {
  ecommerceModuleStoreId: string;
  data: ICatalogStoreUpdateInput;
  expectedUpdatedAt?: string;
}
export interface IStoreUpdateResult extends ICatalogStoreResult {}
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
export interface IStoreDeleteResult extends ICatalogStoreResult {}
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
  data: ICatalogProductUpdateInput;
}
export interface IProductUpdateResult extends ICatalogProductResult {}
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
export interface IProductDeleteResult extends ICatalogProductResult {}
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
  data: ICatalogOfferCreateInput;
}
export interface ICreateStoreOfferRecordResult extends ICatalogOfferResult {}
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
  data: ICatalogOfferUpdateInput;
}
export interface IOfferUpdateResult extends ICatalogOfferResult {}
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
export interface IOfferDeleteResult extends ICatalogOfferResult {}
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
  data: ICatalogOfferLinkCreateInput;
}
export interface IOfferLinkCreateResult extends ICatalogOfferLinkResult {}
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
  data: ICatalogOfferLinkUpdateInput;
}
export interface IOfferLinkUpdateResult extends ICatalogOfferLinkResult {}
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
export interface IOfferLinkDeleteResult extends ICatalogOfferLinkResult {}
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
  data: ICatalogAttributeUpdateInput;
}
export interface IAttributeUpdateResult extends ICatalogAttributeResult {}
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
export interface IAttributeDeleteResult extends ICatalogAttributeResult {}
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
  data: ICatalogStoreAttributeCreateInput;
}
export interface IStoreAttributeCreateResult extends ICatalogStoreAttributeResult {}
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
  data: ICatalogStoreAttributeUpdateInput;
}
export interface IStoreAttributeUpdateResult extends ICatalogStoreAttributeResult {}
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
export interface IStoreAttributeDeleteResult extends ICatalogStoreAttributeResult {}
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
  data: ICatalogProductAttributeCreateInput;
}
export interface IProductAttributeCreateResult extends ICatalogProductAttributeResult {}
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
  data: ICatalogProductAttributeUpdateInput;
}
export interface IProductAttributeUpdateResult extends ICatalogProductAttributeResult {}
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
export interface IProductAttributeDeleteResult extends ICatalogProductAttributeResult {}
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
  data: ICatalogOfferAttributeCreateInput;
}
export interface IOfferAttributeCreateResult extends ICatalogOfferAttributeResult {}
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
  data: ICatalogOfferAttributeUpdateInput;
}
export interface IOfferAttributeUpdateResult extends ICatalogOfferAttributeResult {}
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
export interface IOfferAttributeDeleteResult extends ICatalogOfferAttributeResult {}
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
  data: ICatalogAttributeKeyLinkCreateInput;
}
export interface IAttributeKeyLinkCreateResult extends ICatalogAttributeKeyLinkResult {}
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
  data: ICatalogAttributeKeyLinkUpdateInput;
}
export interface IAttributeKeyLinkUpdateResult extends ICatalogAttributeKeyLinkResult {}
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
export interface IAttributeKeyLinkDeleteResult extends ICatalogAttributeKeyLinkResult {}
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
  data: ICatalogAttributeCurrencyCreateInput;
}
export interface IAttributeCurrencyCreateResult extends ICatalogAttributeCurrencyResult {}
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
  data: ICatalogAttributeCurrencyUpdateInput;
}
export interface IAttributeCurrencyUpdateResult extends ICatalogAttributeCurrencyResult {}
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
export interface IAttributeCurrencyDeleteResult extends ICatalogAttributeCurrencyResult {}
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
