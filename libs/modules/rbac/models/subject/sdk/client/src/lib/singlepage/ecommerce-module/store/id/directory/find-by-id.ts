"use client";

import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeDirectoryRecordPath } from "@sps/rbac/models/subject/sdk/model";
import { storeProductTopics } from "../product/cache";
import { type IQueryOptions, useStoreQuery } from "../../utils";
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdDirectoryFindByIdResult"];
type IVariables =
  IServerProps["IEcommerceModuleStoreFindByIdDirectoryFindByIdProps"];
export type IProps = IVariables & IQueryOptions;
export function action(props: IProps) {
  return useStoreQuery(
    storeDirectoryRecordPath(props),
    props,
    api.ecommerceModuleStoreFindByIdDirectoryFindById,
    Boolean(props.ecommerceModuleStoreId && props.recordId),
    [
      ...storeProductTopics,
      "ecommerce.categories",
      "rbac.roles-to-permissions",
      "rbac.permissions",
    ],
  );
}
