"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeIntakePath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskOfferFindResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeIntakePath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskOfferFind,
    Boolean(props.ecommerceModuleStoreId),
  );
}
