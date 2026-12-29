"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeProductCountPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreCountQuery } from "../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdProductCountProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductCountResult"];

export function action(props: IProps) {
  return useStoreCountQuery(
    storeProductCountPath(props),
    props,
    api.ecommerceModuleStoreFindByIdProductCount,
    Boolean(props.ecommerceModuleStoreId),
    ["ecommerce.products", "ecommerce.stores-to-products"],
  );
}
