"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeTasksPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskFindProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeTasksPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskFind,
    Boolean(props.ecommerceModuleStoreId),
    ["social.profiles-to-chats"],
  );
}
