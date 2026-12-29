"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeFunnelPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleFunnelFindBySlugResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeFunnelPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleFunnelFindBySlug,
    Boolean(props.ecommerceModuleStoreId && props.params.funnelSlug),
  );
}
