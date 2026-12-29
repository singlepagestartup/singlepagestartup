"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeOrdersPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOrderFindProps"] & IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdOrderFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeOrdersPath(props),
    props,
    api.ecommerceModuleStoreFindByIdOrderFind,
    Boolean(props.ecommerceModuleStoreId),
    [
      "rbac.subjects-to-ecommerce-module-orders",
      "rbac.roles",
      "ecommerce.stores-to-orders",
      "rbac.subjects-to-roles",
    ],
  );
}
