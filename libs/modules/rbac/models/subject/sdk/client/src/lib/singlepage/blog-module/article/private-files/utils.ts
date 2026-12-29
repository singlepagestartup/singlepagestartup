"use client";

import { route as placementsRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route as permissionsRoute } from "@sps/rbac/models/permission/sdk/model";
import { route as grantsRoute } from "@sps/rbac/relations/roles-to-permissions/sdk/model";
import {
  articlePrivateFilesPath,
  clientHost,
} from "@sps/rbac/models/subject/sdk/model";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

import type { IProps as IServerProps } from "@sps/rbac/models/subject/sdk/server";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model";
export async function saveArticleFile<
  T extends IServerProps["IBlogModuleArticleFindByIdPrivateFileFindProps"],
>(props: T, write: (props: T) => Promise<IArticlePrivateFiles>) {
  const path = articlePrivateFilesPath(props.articleId);
  const host = props.host ?? clientHost;
  const queryKey = consistencyQueryKey(path, undefined, host);
  const result = await write({
    ...props,
    host,
    options: {
      ...props.options,
      headers: saturateHeaders(props.options?.headers),
    },
  }).catch(async (error: unknown) => {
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
    invalidateRouteQueries(queryClient, placementsRoute),
    invalidateRouteQueries(queryClient, permissionsRoute),
    invalidateRouteQueries(queryClient, grantsRoute),
  ]);
  return result;
}
