"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { route as subjectsToIdentitiesRoute } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
export type IProps = IServerProps["IProviderConnectionsProps"];
export type IChangeProps = IServerProps["IChangeProviderConnectionProps"];
type ISubjectProps = IServerProps["ISubjectProviderConnectionProps"];
const settingsPath = ({ id, storeId }: { id: string; storeId?: string }) =>
  `${route}/${encodeURIComponent(id)}${storeId ? `/stores/${encodeURIComponent(storeId)}` : ""}/provider-connections`;
const associationTopics = [
  "rbac.subjects-to-identities",
  "rbac.identities",
  "rbac.subjects-to-ecommerce-module-stores",
];
function authorized<T extends { options?: IProps["options"] }>(props: T) {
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
export function useSubjectProviderConnection(props: ISubjectProps) {
  const path = settingsPath(props);
  const enabled = Boolean(props.id && props.subjectId);
  useEffect(() => {
    if (!enabled) return;
    return subscription(path, queryClient);
  }, [enabled, path]);
  return useQuery({
    queryKey: consistencyQueryKey(
      path,
      { view: "associations", subjectId: props.subjectId },
      clientHost,
    ),
    enabled,
    meta: { topics: associationTopics },
    retry: false,
    queryFn: () => api.providerAssociationSettings(authorized(props)),
  });
}

// Keep write-only credentials out of mutation caches, realtime events and sessionStorage.
export async function changeProviderConnection(props: IChangeProps) {
  const result = await api.changeProviderConnection({
    ...authorized(props),
    data: props.data,
  });
  // A Subject may appear in multiple store views as well as the admin editor.
  const paths = new Set([settingsPath(props)]);
  if ("subjectId" in props.data) {
    for (const {
      queryKey: [path],
    } of queryClient.getQueryCache().getAll()) {
      if (
        typeof path === "string" &&
        path.startsWith(route + "/") &&
        path.endsWith("/provider-connections")
      )
        paths.add(path);
    }
  }
  await Promise.all([
    ...Array.from(paths, (path) => invalidateRouteQueries(queryClient, path)),
    invalidateRouteQueries(queryClient, subjectsToIdentitiesRoute),
  ]);
  return result;
}
