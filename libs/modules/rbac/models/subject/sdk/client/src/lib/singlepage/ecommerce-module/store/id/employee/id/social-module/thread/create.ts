"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  storeCreateEmployeeThreadPath,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../../../../utils";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreateResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate,
    storeCreateEmployeeThreadPath,
    (result, { id }) =>
      invalidateRouteQueries(
        queryClient,
        `${route}/${id}/social-module/chats/${result.data.chatId}/threads`,
      ),
  );
}
