"use client";

import { useMutation } from "@tanstack/react-query";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import { route as permissionRoute } from "@sps/rbac/models/permission/sdk/model";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";

export type IProps = IServerProps["ICreatePublicReadPermissionProps"]["data"];
export type IResult = IServerResult["ICreatePublicReadPermissionResult"];

export function action() {
  return useMutation<IResult, Error, IProps>(
    {
      mutationKey: [route + "/permissions"],
      mutationFn: (data) =>
        api.createPublicReadPermission({
          host: clientHost,
          data,
          options: { headers: saturateHeaders() },
        }),
      onSuccess: async (_, data) => {
        await Promise.all([
          invalidateRouteQueries(queryClient, permissionRoute),
          invalidateRouteQueries(queryClient, data.route),
        ]);
      },
      retry: false,
    },
    queryClient,
  );
}
