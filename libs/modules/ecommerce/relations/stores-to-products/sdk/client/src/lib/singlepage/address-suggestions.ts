"use client";
import { useEffect, useMemo } from "react";
import { createId } from "@paralleldrive/cuid2";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
} from "@sps/ecommerce/relations/stores-to-products/sdk/server";
import {
  clientHost,
  route,
  type IAddressSuggestionsResult,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps = IServerProps["IAddressSuggestionsProps"] & {
  reactQueryOptions?: Partial<UseQueryOptions<IAddressSuggestionsResult>>;
};

export function action(props: IProps) {
  // Address text stays in this short-lived request, outside shared consistency metadata.
  const requestId = useMemo(
    () => createId(),
    [props.data.offerId, props.data.query, props.data.language],
  );
  const path = route + "/" + props.data.offerId + "/address-suggestions";
  useEffect(() => subscription(path, queryClient), [path]);
  return useQuery<IAddressSuggestionsResult>({
    ...props.reactQueryOptions,
    queryKey: [...consistencyQueryKey(path, undefined, clientHost), requestId],
    meta: {
      ...props.reactQueryOptions?.meta,
      topics: [
        "rbac.permissions",
        "rbac.roles-to-permissions",
        "rbac.subjects-to-roles",
        "rbac.roles",
        "ecommerce.products",
        "ecommerce.stores-to-products",
      ],
    },
    staleTime: Math.min(
      Math.max(
        typeof props.reactQueryOptions?.staleTime === "number"
          ? props.reactQueryOptions.staleTime
          : 30_000,
        0,
      ),
      30_000,
    ),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) =>
      api.addressSuggestions({
        data: props.data,
        host: clientHost,
        options: {
          ...props.options,
          signal,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
  });
}
