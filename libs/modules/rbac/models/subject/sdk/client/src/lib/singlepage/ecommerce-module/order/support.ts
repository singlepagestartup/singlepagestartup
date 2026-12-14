"use client";

import { useMutation } from "@tanstack/react-query";
import {
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";

export type IProps = IServerProps["IEcommerceModuleOrderSupportProps"];
export type IResult = IServerResult["IEcommerceModuleOrderSupportResult"];

export function action() {
  return useMutation({
    mutationFn: (props: IProps) =>
      api.ecommerceModuleOrderSupport({
        ...props,
        host: props.host ?? clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    retry: false,
    onSuccess: async (_, { id }) => {
      await invalidateRouteQueries(
        queryClient,
        `${route}/${id}/ecommerce-module/orders`,
      );
    },
  });
}
