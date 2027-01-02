"use client";
import {
  useMutation,
  useQuery,
  type UseQueryOptions,
  type UseMutationOptions,
  type DefaultError,
} from "@tanstack/react-query";
import { useEffect } from "react";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  queryClient,
  appendToListQueries,
  patchInListQueries,
  removeFromListQueries,
  subscription,
  consistencyQueryKey,
} from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";

type IServerContextProps = IServerProps["IEcommerceModuleCatalogContextProps"];
export interface IContextProps extends IServerContextProps {
  reactQueryOptions?: Partial<
    UseQueryOptions<IServerResult["IEcommerceModuleCatalogContextResult"]>
  >;
}

export function context(props: IContextProps) {
  const key = `${route}/${props.id}/ecommerce-module/catalogue-context`;
  useEffect(() => subscription(key, queryClient), [key]);
  return useQuery<IServerResult["IEcommerceModuleCatalogContextResult"]>({
    ...props.reactQueryOptions,
    queryKey: consistencyQueryKey(key, undefined, clientHost),
    meta: {
      topics: [
        "ecommerce.stores",
        "ecommerce.products",
        "ecommerce.stores-to-products",
        "ecommerce.stores-to-products-to-stores-to-products",
        "ecommerce.attributes",
        "ecommerce.attribute-keys",
        "ecommerce.stores-to-attributes",
        "ecommerce.products-to-attributes",
        "ecommerce.stores-to-products-to-attributes",
        "ecommerce.attribute-keys-to-attributes",
        "ecommerce.attributes-to-billing-module-currencies",
        "billing.currencies",
        "rbac.subjects-to-ecommerce-module-stores",
        "rbac.subjects-to-ecommerce-module-products",
      ],
      ...props.reactQueryOptions?.meta,
    },
    queryFn: () =>
      api.ecommerceModuleCatalogContext({
        ...props,
        host: clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
  });
}

interface ICatalogHookOptions<T, R extends { id: string }> {
  reactQueryOptions?: Partial<UseMutationOptions<R, DefaultError, T>>;
}
interface ICatalogOperation<T, R extends { id: string }> {
  method: "POST" | "PATCH" | "DELETE";
  path: string;
  entity: string;
  execute: (props: T) => Promise<R>;
}

function useCatalogWrite<
  T extends {
    id: string;
    host?: string;
    options?: IServerContextProps["options"];
  },
  R extends { id: string },
>(operation: ICatalogOperation<T, R>, props: ICatalogHookOptions<T, R>) {
  const { onSuccess, ...options } = props.reactQueryOptions ?? {};
  const { method, entity, path } = operation;
  const entityRoute = "/api/ecommerce/" + entity;
  return useMutation<R, DefaultError, T>({
    ...options,
    mutationKey: [`${route}/:id/ecommerce-module/${path}`, method],
    mutationFn: (variables) =>
      operation.execute({
        ...variables,
        host: variables.host ?? clientHost,
        options: {
          ...variables.options,
          headers: saturateHeaders(variables.options?.headers),
        },
      }),
    async onSuccess(...args) {
      const [data, variables] = args;
      if (method === "DELETE") {
        removeFromListQueries(queryClient, entityRoute, data.id);
        queryClient.removeQueries({ queryKey: [`${entityRoute}/${data.id}`] });
      } else {
        patchInListQueries(queryClient, entityRoute, data.id, data);
        if (method === "POST")
          appendToListQueries(queryClient, entityRoute, data);
        for (const query of queryClient
          .getQueryCache()
          .findAll({ queryKey: [`${entityRoute}/${data.id}`] })) {
          queryClient.setQueryData(query.queryKey, (old: unknown) =>
            old && typeof old === "object" ? { ...old, ...data } : old,
          );
        }
      }
      const base = `${route}/${variables.id}`;
      await queryClient.invalidateQueries({
        predicate: (query) => {
          const key = String(query.queryKey[0]);
          return (
            key.startsWith(entityRoute) ||
            key.startsWith(base + "/ecommerce-module/stores/") ||
            key === base + "/ecommerce-module/catalogue-context" ||
            (["stores", "products", "stores-to-products"].includes(entity) &&
              key === base + "/ecommerce-module/stores")
          );
        },
      });
      globalActionsStore.getState().addAction({
        type: "mutation",
        name:
          base +
          "/ecommerce-module/" +
          path.replace(/:(\w+)/g, (_, key: string) =>
            String(Reflect.get(variables, key)),
          ),
        props: variables,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });
      await onSuccess?.(...args);
    },
  });
}

export type IStoreAttributeSetProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeSetProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeSetResult"]
>;
export function storeAttributeSet(props: IStoreAttributeSetProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/attributes",
      entity: "attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeSet,
    },
    props,
  );
}

export type IProductAttributeSetProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleProductFindByIdAttributeSetProps"],
  IServerResult["IEcommerceModuleProductFindByIdAttributeSetResult"]
>;
export function productAttributeSet(props: IProductAttributeSetProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "products/:ecommerceModuleProductId/attributes",
      entity: "attributes",
      execute: api.ecommerceModuleProductFindByIdAttributeSet,
    },
    props,
  );
}

export type IOfferAttributeSetProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeSetResult"]
>;
export function offerAttributeSet(props: IOfferAttributeSetProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/attributes",
      entity: "attributes",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet,
    },
    props,
  );
}

export type IStoreCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreCreateProps"],
  IServerResult["IEcommerceModuleStoreCreateResult"]
>;
export function storeCreate(props: IStoreCreateProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores",
      entity: "stores",
      execute: api.ecommerceModuleStoreCreate,
    },
    props,
  );
}

export type IStoreUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdUpdateResult"]
>;
export function storeUpdate(props: IStoreUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId",
      entity: "stores",
      execute: api.ecommerceModuleStoreFindByIdUpdate,
    },
    props,
  );
}

export type IStoreDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdDeleteResult"]
>;
export function storeDelete(props: IStoreDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId",
      entity: "stores",
      execute: api.ecommerceModuleStoreFindByIdDelete,
    },
    props,
  );
}

export type IProductUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleCatalogProductUpdateProps"],
  IServerResult["IEcommerceModuleCatalogProductUpdateResult"]
>;
export function productUpdate(props: IProductUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "products/:productId",
      entity: "products",
      execute: api.ecommerceModuleCatalogProductUpdate,
    },
    props,
  );
}

export type IProductDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleCatalogProductDeleteProps"],
  IServerResult["IEcommerceModuleCatalogProductDeleteResult"]
>;
export function productDelete(props: IProductDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "products/:productId",
      entity: "products",
      execute: api.ecommerceModuleCatalogProductDelete,
    },
    props,
  );
}

export type ICreateStoreOfferRecordProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferCreateResult"]
>;
export function createStoreOfferRecord(
  props: ICreateStoreOfferRecordProps = {},
) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/offers",
      entity: "stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferCreate,
    },
    props,
  );
}

export type IOfferUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdUpdateResult"]
>;
export function offerUpdate(props: IOfferUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId",
      entity: "stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdUpdate,
    },
    props,
  );
}

export type IOfferDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdDeleteResult"]
>;
export function offerDelete(props: IOfferDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId",
      entity: "stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdDelete,
    },
    props,
  );
}

export type IOfferLinkCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdLinkCreateResult"]
>;
export function offerLinkCreate(props: IOfferLinkCreateProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/links",
      entity: "stores-to-products-to-stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdLinkCreate,
    },
    props,
  );
}

export type IOfferLinkUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdateResult"]
>;
export function offerLinkUpdate(props: IOfferLinkUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/links/:linkId",
      entity: "stores-to-products-to-stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdUpdate,
    },
    props,
  );
}

export type IOfferLinkDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDeleteResult"]
>;
export function offerLinkDelete(props: IOfferLinkDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/links/:linkId",
      entity: "stores-to-products-to-stores-to-products",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdLinkFindByIdDelete,
    },
    props,
  );
}

export type IAttributeUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdUpdateResult"]
>;
export function attributeUpdate(props: IAttributeUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId",
      entity: "attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeFindByIdUpdate,
    },
    props,
  );
}

export type IAttributeDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdDeleteResult"]
>;
export function attributeDelete(props: IAttributeDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId",
      entity: "attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeFindByIdDelete,
    },
    props,
  );
}

export type IStoreAttributeCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeLinkCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeLinkCreateResult"]
>;
export function storeAttributeCreate(props: IStoreAttributeCreateProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/attribute-links",
      entity: "stores-to-attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeLinkCreate,
    },
    props,
  );
}

export type IStoreAttributeUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeLinkFindByIdUpdateResult"]
>;
export function storeAttributeUpdate(props: IStoreAttributeUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/attribute-links/:linkId",
      entity: "stores-to-attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeLinkFindByIdUpdate,
    },
    props,
  );
}

export type IStoreAttributeDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeLinkFindByIdDeleteResult"]
>;
export function storeAttributeDelete(props: IStoreAttributeDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/attribute-links/:linkId",
      entity: "stores-to-attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeLinkFindByIdDelete,
    },
    props,
  );
}

export type IProductAttributeCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreateResult"]
>;
export function productAttributeCreate(
  props: IProductAttributeCreateProps = {},
) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/products/:ecommerceModuleProductId/attribute-links",
      entity: "products-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkCreate,
    },
    props,
  );
}

export type IProductAttributeUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdateResult"]
>;
export function productAttributeUpdate(
  props: IProductAttributeUpdateProps = {},
) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/products/:ecommerceModuleProductId/attribute-links/:linkId",
      entity: "products-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdUpdate,
    },
    props,
  );
}

export type IProductAttributeDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDeleteResult"]
>;
export function productAttributeDelete(
  props: IProductAttributeDeleteProps = {},
) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/products/:ecommerceModuleProductId/attribute-links/:linkId",
      entity: "products-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdProductFindByIdAttributeLinkFindByIdDelete,
    },
    props,
  );
}

export type IOfferAttributeCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreateResult"]
>;
export function offerAttributeCreate(props: IOfferAttributeCreateProps = {}) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/attribute-links",
      entity: "stores-to-products-to-attributes",
      execute: api.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkCreate,
    },
    props,
  );
}

export type IOfferAttributeUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdateResult"]
>;
export function offerAttributeUpdate(props: IOfferAttributeUpdateProps = {}) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/attribute-links/:linkId",
      entity: "stores-to-products-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdUpdate,
    },
    props,
  );
}

export type IOfferAttributeDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDeleteResult"]
>;
export function offerAttributeDelete(props: IOfferAttributeDeleteProps = {}) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/offers/:ecommerceModuleOfferId/attribute-links/:linkId",
      entity: "stores-to-products-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdOfferFindByIdAttributeLinkFindByIdDelete,
    },
    props,
  );
}

export type IAttributeKeyLinkCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyCreateResult"]
>;
export function attributeKeyLinkCreate(
  props: IAttributeKeyLinkCreateProps = {},
) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/keys",
      entity: "attribute-keys-to-attributes",
      execute: api.ecommerceModuleStoreFindByIdAttributeFindByIdKeyCreate,
    },
    props,
  );
}

export type IAttributeKeyLinkUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdateResult"]
>;
export function attributeKeyLinkUpdate(
  props: IAttributeKeyLinkUpdateProps = {},
) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/keys/:linkId",
      entity: "attribute-keys-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdUpdate,
    },
    props,
  );
}

export type IAttributeKeyLinkDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDeleteResult"]
>;
export function attributeKeyLinkDelete(
  props: IAttributeKeyLinkDeleteProps = {},
) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/keys/:linkId",
      entity: "attribute-keys-to-attributes",
      execute:
        api.ecommerceModuleStoreFindByIdAttributeFindByIdKeyFindByIdDelete,
    },
    props,
  );
}

export type IAttributeCurrencyCreateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreateResult"]
>;
export function attributeCurrencyCreate(
  props: IAttributeCurrencyCreateProps = {},
) {
  return useCatalogWrite(
    {
      method: "POST",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/currencies",
      entity: "attributes-to-billing-module-currencies",
      execute: api.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyCreate,
    },
    props,
  );
}

export type IAttributeCurrencyUpdateProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdateResult"]
>;
export function attributeCurrencyUpdate(
  props: IAttributeCurrencyUpdateProps = {},
) {
  return useCatalogWrite(
    {
      method: "PATCH",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/currencies/:linkId",
      entity: "attributes-to-billing-module-currencies",
      execute:
        api.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdUpdate,
    },
    props,
  );
}

export type IAttributeCurrencyDeleteProps = ICatalogHookOptions<
  IServerProps["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteProps"],
  IServerResult["IEcommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDeleteResult"]
>;
export function attributeCurrencyDelete(
  props: IAttributeCurrencyDeleteProps = {},
) {
  return useCatalogWrite(
    {
      method: "DELETE",
      path: "stores/:ecommerceModuleStoreId/attributes/:ecommerceModuleAttributeId/currencies/:linkId",
      entity: "attributes-to-billing-module-currencies",
      execute:
        api.ecommerceModuleStoreFindByIdAttributeFindByIdCurrencyFindByIdDelete,
    },
    props,
  );
}
