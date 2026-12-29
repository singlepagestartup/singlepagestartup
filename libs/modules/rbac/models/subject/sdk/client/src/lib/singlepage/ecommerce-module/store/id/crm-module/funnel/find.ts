"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeFunnelsPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleFunnelFindProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleFunnelFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeFunnelsPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleFunnelFind,
    Boolean(props.ecommerceModuleStoreId),
    [
      "rbac.roles",
      "rbac.subjects-to-roles",
      "ecommerce.stores-to-products-to-crm-module-funnels",
    ],
  );
}
