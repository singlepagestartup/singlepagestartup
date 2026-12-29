"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  storeJoinTaskChatPath,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../../../../../utils";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoinResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdCrmModuleTaskFindByIdSocialModuleChatJoin,
    storeJoinTaskChatPath,
    (_result, { id }) =>
      invalidateRouteQueries(
        queryClient,
        `${route}/${id}/social-module/profiles`,
      ),
  );
}
