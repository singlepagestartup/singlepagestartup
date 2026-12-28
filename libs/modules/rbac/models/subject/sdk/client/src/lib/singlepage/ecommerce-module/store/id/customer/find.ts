"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeCustomersPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCustomerFindProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCustomerFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeCustomersPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCustomerFind,
    Boolean(props.ecommerceModuleStoreId),
    [
      "rbac.subjects-to-ecommerce-module-orders",
      "rbac.roles",
      "ecommerce.stores-to-orders",
      "rbac.subjects-to-roles",
    ],
  );
}
