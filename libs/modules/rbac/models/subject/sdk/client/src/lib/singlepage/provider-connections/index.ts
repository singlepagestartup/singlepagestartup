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
export interface ISubjectProps {
  id: string;
  storeId?: string;
  subjectId: string;
  options?: IProps["options"];
}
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

function useSettings<T>(
  path: string,
  enabled: boolean,
  read: () => Promise<T>,
  before?: string,
) {
  useEffect(() => {
    return enabled ? subscription(path, queryClient) : undefined;
  }, [enabled, path]);
  return useQuery({
    queryKey: consistencyQueryKey(
      path,
      before ? { before } : undefined,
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
    queryFn: read,
    staleTime: 0,
    retry: false,
  });
}
export function useSubjectProviderConnection(props: ISubjectProps) {
  const { id, storeId, subjectId: agentSubjectId, options } = props;
  const path = [
    route,
    encodeURIComponent(id),
    ...(storeId ? ["stores", encodeURIComponent(storeId)] : []),
    "agents",
    encodeURIComponent(agentSubjectId),
    "provider-connections",
  ].join("/");
  return useSettings(path, Boolean(id && agentSubjectId), () =>
    storeId
      ? api.storeAgentProviderConnections(
          authorized({ id, storeId, agentSubjectId, options }),
        )
      : api.adminAgentProviderConnections(
          authorized({ id, agentSubjectId, options }),
        ),
  );
}
// Keep write-only credentials out of mutation caches, realtime events and sessionStorage.
async function refresh(request: Promise<{ id: string }>) {
  const result = await request;
  const paths = new Set<string>([subjectsToIdentitiesRoute]);
  for (const {
    queryKey: [path],
    meta,
  } of queryClient.getQueryCache().getAll()) {
    if (
      typeof path === "string" &&
      path.startsWith(route + "/") &&
      (path.includes("/provider-connections") ||
        (Array.isArray(meta?.topics) &&
          meta.topics.includes("rbac.subjects-to-identities")))
    )
      paths.add(path);
  }
  await Promise.all(
    Array.from(paths, (path) => invalidateRouteQueries(queryClient, path)),
  );
  return result;
}
export function storeAgentProviderConnections(
  props: IServerProps["IStoreAgentProviderConnectionsProps"],
) {
  const path = [
    route,
    encodeURIComponent(props.id),
    ...[
      "stores",
      props.storeId,
      "agents",
      props.agentSubjectId,
      "provider-connections",
    ].map(encodeURIComponent),
  ].join("/");
  return useSettings(
    path,
    Boolean(props.id && props.storeId && props.agentSubjectId),
    () => api.storeAgentProviderConnections(authorized(props)),
  );
}
export function connectStoreProvider(
  props: IServerProps["IConnectStoreProviderProps"],
) {
  return refresh(api.connectStoreProvider(authorized(props)));
}
export function rotateStoreProvider(
  props: IServerProps["IRotateStoreProviderProps"],
) {
  return refresh(api.rotateStoreProvider(authorized(props)));
}
export function revokeStoreProvider(
  props: IServerProps["IRevokeStoreProviderProps"],
) {
  return refresh(api.revokeStoreProvider(authorized(props)));
}
export function adminAgentProviderConnections(
  props: IServerProps["IAdminAgentProviderConnectionsProps"],
) {
  const path = [
    route,
    encodeURIComponent(props.id),
    ...["agents", props.agentSubjectId, "provider-connections"].map(
      encodeURIComponent,
    ),
  ].join("/");
  return useSettings(path, Boolean(props.id && props.agentSubjectId), () =>
    api.adminAgentProviderConnections(authorized(props)),
  );
}
export function connectAdminProvider(
  props: IServerProps["IConnectAdminProviderProps"],
) {
  return refresh(api.connectAdminProvider(authorized(props)));
}
export function rotateAdminProvider(
  props: IServerProps["IRotateAdminProviderProps"],
) {
  return refresh(api.rotateAdminProvider(authorized(props)));
}
export function revokeAdminProvider(
  props: IServerProps["IRevokeAdminProviderProps"],
) {
  return refresh(api.revokeAdminProvider(authorized(props)));
}
export function providerConnections(
  props: IServerProps["IProviderConnectionsProps"],
) {
  const path = [
    route,
    encodeURIComponent(props.id),
    ...["stores", props.storeId, "provider-connections"].map(
      encodeURIComponent,
    ),
  ].join("/");
  return useSettings(
    path,
    Boolean(props.id && props.storeId),
    () => api.providerConnections(authorized(props)),
    props.before,
  );
}
export function providerAssociationSettings(
  props: IServerProps["IProviderAssociationSettingsProps"],
) {
  const path = [
    route,
    encodeURIComponent(props.id),
    ...["stores", props.storeId, "provider-connections", "associations"].map(
      encodeURIComponent,
    ),
  ].join("/");
  return useSettings(path, Boolean(props.id && props.storeId), () =>
    api.providerAssociationSettings(authorized(props)),
  );
}
export function reconcileStoreProvider(
  props: IServerProps["IReconcileStoreProviderProps"],
) {
  return refresh(api.reconcileStoreProvider(authorized(props)));
}
export function fundStoreProvider(
  props: IServerProps["IFundStoreProviderProps"],
) {
  return refresh(api.fundStoreProvider(authorized(props)));
}
