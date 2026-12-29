"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeEmployeesPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdEmployeeFindProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdEmployeeFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeEmployeesPath(props),
    props,
    api.ecommerceModuleStoreFindByIdEmployeeFind,
    Boolean(props.ecommerceModuleStoreId),
    ["rbac.roles", "rbac.subjects-to-roles"],
  );
}
