"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { route as placementsRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route as permissionsRoute } from "@sps/rbac/models/permission/sdk/model";
import { route as grantsRoute } from "@sps/rbac/relations/roles-to-permissions/sdk/model";
import {
  articleAccessTopics,
  articlePrivateFilePlacementsPath,
  articlePrivateFilesPath,
  clientHost,
} from "@sps/rbac/models/subject/sdk/model";
import {
  api,
  type IProps as IServerProps,
  type IResult as IServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps = IServerProps["IBlogArticlePrivateFilesProps"];
export type IResult = IServerResult["IBlogArticlePrivateFilesResult"];
export type IChangeProps = IServerProps["IBlogArticlePrivateFileChangeProps"];
export type IChangeResult =
  IServerResult["IBlogArticlePrivateFileChangeResult"];

export function privateFiles(props: IProps) {
  const path = articlePrivateFilesPath(props.articleId);
  const host = props.host ?? clientHost;
  const enabled = Boolean(props.articleId);
  useEffect(
    () => (enabled ? subscription(path, queryClient) : undefined),
    [enabled, path],
  );

  return useQuery<IResult>({
    queryKey: consistencyQueryKey(path, undefined, host),
    enabled,
    gcTime: 0,
    retry: false,
    meta: {
      topics: [
        "blog.articles-to-file-storage-module-files",
        "rbac.roles-to-permissions",
        "rbac.permissions",
        "rbac.roles",
        "file-storage.files",
      ],
    },
    queryFn: ({ signal }) =>
      api.blogArticlePrivateFiles({
        ...props,
        host,
        options: {
          ...props.options,
          signal,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
  });
}

export function privateFilePlacements(props: IProps) {
  const path = articlePrivateFilePlacementsPath(props.articleId);
  const host = props.host ?? clientHost;
  const enabled = Boolean(props.articleId);
  useEffect(
    () => (enabled ? subscription(path, queryClient) : undefined),
    [enabled, path],
  );

  return useQuery({
    queryKey: consistencyQueryKey(path, undefined, host),
    enabled,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    meta: { topics: [...articleAccessTopics, "file-storage.files"] },
    queryFn: ({ signal }) =>
      api.blogArticlePrivateFilePlacements({
        ...props,
        host,
        options: {
          ...props.options,
          signal,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
  });
}

export async function changePrivateFile(
  props: IChangeProps,
): Promise<IChangeResult> {
  const path = articlePrivateFilesPath(props.articleId);
  const host = props.host ?? clientHost;
  const queryKey = consistencyQueryKey(path, undefined, host);
  const result = await api
    .blogArticlePrivateFileChange({
      ...props,
      host,
      options: {
        ...props.options,
        headers: saturateHeaders(props.options?.headers),
      },
    })
    .catch(async (error: unknown) => {
      if (
        error instanceof Error &&
        "status" in error &&
        (error.status === 401 || error.status === 403)
      ) {
        await queryClient.resetQueries({ queryKey, exact: true });
      }
      throw error;
    });
  if (queryClient.getQueryState(queryKey)) {
    queryClient.setQueryData(queryKey, result);
  }
  await Promise.all([
    invalidateRouteQueries(queryClient, path),
    invalidateRouteQueries(
      queryClient,
      articlePrivateFilePlacementsPath(props.articleId),
    ),
    invalidateRouteQueries(queryClient, placementsRoute),
    invalidateRouteQueries(queryClient, permissionsRoute),
    invalidateRouteQueries(queryClient, grantsRoute),
  ]);
  return result;
}
