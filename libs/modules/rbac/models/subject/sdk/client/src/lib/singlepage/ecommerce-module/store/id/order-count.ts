"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeOrderCountPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreCountQuery } from "../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOrderCountProps"] & IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdOrderCountResult"];

export function action(props: IProps) {
  return useStoreCountQuery(
    storeOrderCountPath(props),
    props,
    api.ecommerceModuleStoreFindByIdOrderCount,
    Boolean(props.ecommerceModuleStoreId),
    [
      "ecommerce.orders",
      "ecommerce.stores-to-orders",
      "ecommerce.orders-to-crm-module-tasks",
      "ecommerce.stores-to-products-to-crm-module-tasks",
      "ecommerce.stores-to-products",
    ],
  );
}
