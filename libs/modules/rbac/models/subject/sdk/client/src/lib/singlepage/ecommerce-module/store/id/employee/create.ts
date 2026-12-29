"use client";
import {
  api,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  storeCreateEmployeePath,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import { useStoreMutation } from "../../utils";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";

export type IProps = Record<string, never>;
export type IResult =
  IServerResult["IEcommerceModuleStoreFindByIdEmployeeCreateResult"];

export function action(_props: IProps) {
  return useStoreMutation(
    api.ecommerceModuleStoreFindByIdEmployeeCreate,
    storeCreateEmployeePath,
    (_result, { id }) =>
      invalidateRouteQueries(
        queryClient,
        `${route}/${id}/social-module/profiles`,
      ),
  );
}
