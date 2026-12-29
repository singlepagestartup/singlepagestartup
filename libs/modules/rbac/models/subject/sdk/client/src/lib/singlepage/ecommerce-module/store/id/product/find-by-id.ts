"use client";

import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeProductPath } from "@sps/rbac/models/subject/sdk/model";
import { storeProductTopics } from "./cache";
import { type IQueryOptions, useStoreQuery } from "../../utils";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductFindByIdResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdProductFindByIdProps"];
export type IProps = IVariables & IQueryOptions;
export function action(props: IProps) {
  return useStoreQuery(
    storeProductPath(props),
    props,
    api.ecommerceModuleStoreFindByIdProductFindById,
    Boolean(props.ecommerceModuleStoreId && props.ecommerceModuleProductId),
    props.params?.ordersOffset === undefined
      ? [
          ...storeProductTopics,
          "ecommerce.categories",
          "ecommerce.categories-to-products",
          "ecommerce.products-to-file-storage-module-files",
          "ecommerce.products-to-website-builder-module-widgets",
          "ecommerce.widgets-to-products",
          "ecommerce.widgets",
          "file-storage.files",
          "website-builder.widgets",
        ]
      : [
          ...storeProductTopics,
          "ecommerce.orders",
          "ecommerce.orders-to-products",
          "ecommerce.stores-to-orders",
          "crm.tasks",
          "crm.funnels",
          "crm.funnels-to-stages",
        ],
  );
}
