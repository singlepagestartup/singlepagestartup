"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeOptionsPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskOptionsResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeOptionsPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
    Boolean(props.ecommerceModuleStoreId),
    [],
    { retry: false },
  );
}
