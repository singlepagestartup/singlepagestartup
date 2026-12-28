"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeOverviewPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdOverviewProps"] & IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdOverviewResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeOverviewPath(props),
    props,
    api.ecommerceModuleStoreFindByIdOverview,
    Boolean(props.ecommerceModuleStoreId),
    ["rbac.roles", "rbac.subjects-to-roles", "ecommerce.stores-to-orders"],
  );
}
