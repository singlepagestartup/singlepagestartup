"use client";

import {
  clientHost,
  protectedWidgetAdminPath,
  blogArticlePrivateWidgetSettingsPath,
  blogArticlePrivateWidgetsPath,
  type IProtectedWidgetAdminQuery,
  type IProtectedWidgetAdminUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { usePrivateWidgetRead } from "./private-widget-query";

function request(signal?: AbortSignal) {
  return { host: clientHost, options: { signal, headers: saturateHeaders() } };
}

export function protectedWidgetAdminList({
  search,
  offset,
  limit,
}: IProtectedWidgetAdminQuery) {
  const params = { search, offset, limit };
  return usePrivateWidgetRead(
    protectedWidgetAdminPath(),
    (signal) => api.protectedWidgetAdminList({ ...params, ...request(signal) }),
    params,
  );
}

export function protectedWidgetAdminDetail({ widgetId }: { widgetId: string }) {
  return usePrivateWidgetRead(protectedWidgetAdminPath(widgetId), (signal) =>
    api.protectedWidgetAdminDetail({ widgetId, ...request(signal) }),
  );
}

export async function updateProtectedWidgetAdmin(props: {
  widgetId: string;
  data: IProtectedWidgetAdminUpdate;
}) {
  const path = protectedWidgetAdminPath(props.widgetId);
  const queryKey = consistencyQueryKey(path, undefined, clientHost);
  const result = await api
    .updateProtectedWidgetAdmin({ ...props, ...request() })
    .catch(async (error: unknown) => {
      if (
        error instanceof Error &&
        "status" in error &&
        [401, 403, 404].includes(Number(error.status))
      ) {
        await queryClient.resetQueries({
          queryKey: [protectedWidgetAdminPath()],
        });
        await queryClient.resetQueries({ queryKey, exact: true });
      }
      throw error;
    });
  if (queryClient.getQueryState(queryKey))
    queryClient.setQueryData(queryKey, result);
  const routes = new Set([protectedWidgetAdminPath()]);
  for (const { articleId } of result.placements) {
    routes.add(blogArticlePrivateWidgetSettingsPath(articleId));
    routes.add(blogArticlePrivateWidgetsPath(articleId));
  }
  await Promise.all(
    [...routes].map((route) => invalidateRouteQueries(queryClient, route)),
  );
  return result;
}
