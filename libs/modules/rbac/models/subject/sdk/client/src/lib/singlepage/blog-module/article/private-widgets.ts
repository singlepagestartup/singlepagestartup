"use client";

import { usePrivateWidgetRead } from "../../private-widget-query";
import { route as permissions } from "@sps/rbac/models/permission/sdk/model";
import { route as grants } from "@sps/rbac/relations/roles-to-permissions/sdk/model";
import {
  protectedWidgetAdminPath,
  clientHost,
  blogArticlePrivateWidgetsPath,
  blogArticlePrivateWidgetSettingsPath,
  type IArticlePrivateWidgetChange,
} from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IProps {
  articleId: string;
}

export interface IChangeProps extends IProps {
  data: IArticlePrivateWidgetChange;
}

function requestProps(articleId: string, signal?: AbortSignal) {
  return {
    articleId,
    host: clientHost,
    options: { signal, headers: saturateHeaders() },
  };
}

export function blogArticlePrivateWidgets({ articleId }: IProps) {
  return usePrivateWidgetRead(
    blogArticlePrivateWidgetsPath(articleId),
    (signal) => api.blogArticlePrivateWidgets(requestProps(articleId, signal)),
  );
}

export function blogArticlePrivateWidgetSettings({ articleId }: IProps) {
  return usePrivateWidgetRead(
    blogArticlePrivateWidgetSettingsPath(articleId),
    (signal) =>
      api.blogArticlePrivateWidgetSettings(requestProps(articleId, signal)),
  );
}

export async function changeBlogArticlePrivateWidgets({
  articleId,
  data,
}: IChangeProps) {
  const path = blogArticlePrivateWidgetSettingsPath(articleId);
  const queryKey = consistencyQueryKey(path, undefined, clientHost);
  const result = await api
    .changeBlogArticlePrivateWidgets({ ...requestProps(articleId), data })
    .catch(async (error: unknown) => {
      if (
        error instanceof Error &&
        "status" in error &&
        [401, 403, 404].includes(Number(error.status))
      ) {
        await queryClient.resetQueries({ queryKey, exact: true });
      }
      throw error;
    });
  if (queryClient.getQueryState(queryKey))
    queryClient.setQueryData(queryKey, result);
  await Promise.all(
    [
      path,
      blogArticlePrivateWidgetsPath(articleId),
      protectedWidgetAdminPath(),
      permissions,
      grants,
    ].map((route) => invalidateRouteQueries(queryClient, route)),
  );
  return result;
}
