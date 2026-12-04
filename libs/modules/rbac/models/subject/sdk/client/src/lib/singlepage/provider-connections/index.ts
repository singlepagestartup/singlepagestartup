"use client";
import { useEffect } from "react";
import {
  useQueries,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
} from "@sps/rbac/models/subject/sdk/server";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import type { IProviderAssociationSettings } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { adminRecordsRoute } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
export type IProps = IServerProps["IProviderConnectionsProps"];
export type IChangeProps = IServerProps["IChangeProviderConnectionProps"];
const settingsPath = (props: IProps) =>
  `${route}/${props.id}/stores/${props.storeId}/provider-connections`;
const associationTopics = [
  "rbac.subjects-to-identities",
  "rbac.identities",
  "rbac.subjects-to-ecommerce-module-stores",
];
function authorized(props: IProps) {
  return {
    ...props,
    host: clientHost,
    options: {
      ...props.options,
      headers: saturateHeaders(props.options?.headers),
    },
  };
}
export function providerConnections(props: IProps) {
  const path = settingsPath(props);
  const enabled = Boolean(props.id && props.storeId);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    return subscription(path, queryClient);
  }, [enabled, path]);
  return useQuery({
    queryKey: consistencyQueryKey(
      path,
      props.before ? { before: props.before } : undefined,
      clientHost,
    ),
    enabled,
    meta: {
      topics: [
        ...associationTopics,
        "rbac.subjects",
        "rbac.subjects-to-billing-module-transactions",
        "rbac.executions",
      ],
    },
    queryFn: () => api.providerConnections(authorized(props)),
    staleTime: 0,
  });
}
function associationData(
  results: UseQueryResult<IProviderAssociationSettings>[],
) {
  return results.map(({ data, isSuccess }) => (isSuccess ? data : undefined));
}

export function useProviderAssociationSettings(
  id: string,
  storeIds: readonly string[],
) {
  useEffect(() => {
    if (!id) {
      return;
    }
    const cleanups = storeIds.map((storeId) =>
      subscription(settingsPath({ id, storeId }), queryClient),
    );
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [id, storeIds]);
  return useQueries({
    combine: associationData,
    queries: storeIds.map((storeId) => ({
      queryKey: consistencyQueryKey(
        settingsPath({ id, storeId }),
        { view: "associations" },
        clientHost,
      ),
      enabled: Boolean(id),
      meta: { topics: associationTopics },
      retry: false,
      queryFn: () =>
        api.providerAssociationSettings(authorized({ id, storeId })),
    })),
  });
}

// Keep write-only credentials out of mutation caches, realtime events and sessionStorage.
export async function changeProviderConnection(props: IChangeProps) {
  const result = await api.changeProviderConnection({
    ...authorized(props),
    data: props.data,
  });
  await Promise.all([
    invalidateRouteQueries(queryClient, settingsPath(props)),
    invalidateRouteQueries(queryClient, adminRecordsRoute),
  ]);
  return result;
}
