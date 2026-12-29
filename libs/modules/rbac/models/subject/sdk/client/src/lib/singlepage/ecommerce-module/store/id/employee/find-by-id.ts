"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeEmployeePath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdEmployeeFindByIdProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdEmployeeFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeEmployeePath(props),
    props,
    api.ecommerceModuleStoreFindByIdEmployeeFindById,
    Boolean(props.ecommerceModuleStoreId && props.employeeSubjectId),
    ["social.profiles-to-chats"],
  );
}
