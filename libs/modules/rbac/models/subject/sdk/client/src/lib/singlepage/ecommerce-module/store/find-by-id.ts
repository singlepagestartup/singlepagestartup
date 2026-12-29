"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { ecommerceModuleStorePath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "./utils";

export type IProps = IServerProps["IEcommerceModuleStoreFindByIdProps"] &
  IQueryOptions;

export type IResult = IServerResult["IEcommerceModuleStoreFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    ecommerceModuleStorePath(props),
    props,
    api.ecommerceModuleStoreFindById,
    Boolean(props.ecommerceModuleStoreId),
    ["rbac.roles", "rbac.subjects-to-roles"],
  );
}
