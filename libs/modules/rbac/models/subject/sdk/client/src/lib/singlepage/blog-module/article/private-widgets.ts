"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { route as permissions } from "@sps/rbac/models/permission/sdk/model";
import { route as grants } from "@sps/rbac/relations/roles-to-permissions/sdk/model";
import {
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
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IProps {
  articleId: string;
}

export interface IChangeProps extends IProps {
  data: IArticlePrivateWidgetChange;
}

function usePrivateArticleRead<T>(
  path: string,
  read: (signal: AbortSignal) => Promise<T>,
) {
  useEffect(() => subscription(path, queryClient), [path]);
  return useQuery<T>(
    {
      queryKey: consistencyQueryKey(path, undefined, clientHost),
      gcTime: 0,
      retry: false,
      refetchOnMount: "always",
      refetchOnWindowFocus: "always",
      meta: {
        topics: [
          "blog.articles-to-website-builder-module-widgets",
          "website-builder.widgets",
          "rbac.subjects-to-roles",
          "rbac.roles-to-permissions",
          "rbac.permissions",
          "rbac.roles",
        ],
      },
      queryFn: ({ signal }) => read(signal),
    },
    queryClient,
  );
}

function requestProps(articleId: string, signal?: AbortSignal) {
  return {
    articleId,
    host: clientHost,
    options: { signal, headers: saturateHeaders() },
  };
}

export function blogArticlePrivateWidgets({ articleId }: IProps) {
  return usePrivateArticleRead(
    blogArticlePrivateWidgetsPath(articleId),
    (signal) => api.blogArticlePrivateWidgets(requestProps(articleId, signal)),
  );
}

export function blogArticlePrivateWidgetSettings({ articleId }: IProps) {
  return usePrivateArticleRead(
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
    [path, blogArticlePrivateWidgetsPath(articleId), permissions, grants].map(
      (route) => invalidateRouteQueries(queryClient, route),
    ),
  );
  return result;
}
