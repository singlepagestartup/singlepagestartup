"use client";

import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeDirectoryPath } from "@sps/rbac/models/subject/sdk/model";
import { storeProductTopics } from "../product/cache";
import { type IQueryOptions, useStoreQuery } from "../../utils";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdDirectoryFindResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdDirectoryFindProps"];
export type IProps = IVariables & IQueryOptions;
export function action(props: IProps) {
  return useStoreQuery(
    storeDirectoryPath(props),
    props,
    api.ecommerceModuleStoreFindByIdDirectoryFind,
    Boolean(props.ecommerceModuleStoreId),
    [...storeProductTopics, "ecommerce.categories"],
  );
}
