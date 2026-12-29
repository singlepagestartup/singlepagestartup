"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeCrmModuleTaskCountPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreCountQuery } from "../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskCountProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskCountResult"];

export function action(props: IProps) {
  return useStoreCountQuery(
    storeCrmModuleTaskCountPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskCount,
    Boolean(props.ecommerceModuleStoreId),
    [
      "ecommerce.stores-to-crm-module-funnels",
      "crm.funnels",
      "crm.funnels-to-tasks",
      "crm.tasks",
    ],
  );
}
