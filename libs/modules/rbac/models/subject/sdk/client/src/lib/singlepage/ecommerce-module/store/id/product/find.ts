"use client";

import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeProductsPath } from "@sps/rbac/models/subject/sdk/model";
import { storeProductTopics } from "./cache";
import { type IQueryOptions, useStoreQuery } from "../../utils";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdProductFindResult"];
type IVariables = IServerProps["IEcommerceModuleStoreFindByIdProductFindProps"];
export type IProps = IVariables & IQueryOptions;
export function action(props: IProps) {
  return useStoreQuery(
    storeProductsPath(props),
    props,
    api.ecommerceModuleStoreFindByIdProductFind,
    Boolean(props.ecommerceModuleStoreId),
    storeProductTopics,
  );
}
