"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeCustomerPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCustomerFindByIdProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCustomerFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeCustomerPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCustomerFindById,
    Boolean(props.ecommerceModuleStoreId && props.customerId),
    [
      "rbac.subjects-to-ecommerce-module-orders",
      "rbac.roles",
      "ecommerce.stores-to-orders",
      "rbac.subjects-to-roles",
    ],
  );
}
