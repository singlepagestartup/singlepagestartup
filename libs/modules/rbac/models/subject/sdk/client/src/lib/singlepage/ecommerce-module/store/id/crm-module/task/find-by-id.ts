"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeDetailPath } from "@sps/rbac/models/subject/sdk/model";
import { type IQueryOptions, useStoreQuery } from "../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeDetailPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskFindById,
    Boolean(props.ecommerceModuleStoreId && props.crmModuleTaskId),
    [
      "social.profiles-to-chats",
      "ecommerce.stores-to-orders",
      "social.messages",
      "social.threads-to-messages",
      "social.chats-to-messages",
      "social.profiles-to-messages",
    ],
  );
}
