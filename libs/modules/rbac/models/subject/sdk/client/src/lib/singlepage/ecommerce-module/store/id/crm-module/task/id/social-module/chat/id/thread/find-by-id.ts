"use client";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { storeThreadPath } from "@sps/rbac/models/subject/sdk/model";
import {
  type IQueryOptions,
  useStoreQuery,
} from "../../../../../../../../utils";

export type IProps =
  IServerProps["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdProps"] &
    IQueryOptions;

export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindByIdResult"];

export function action(props: IProps) {
  return useStoreQuery(
    storeThreadPath(props),
    props,
    api.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatFindByIdThreadFindById,
    Boolean(
      props.ecommerceModuleStoreId &&
      props.crmModuleTaskId &&
      props.socialModuleChatId &&
      props.socialModuleThreadId,
    ),
    [
      "social.messages",
      "social.threads-to-messages",
      "social.chats-to-messages",
      "social.profiles-to-messages",
      "social.messages-to-file-storage-module-files",
      "social.actions",
      "social.threads-to-actions",
      "social.chats-to-actions",
      "social.profiles-to-actions",
      "social.profiles-to-chats",
    ],
  );
}
