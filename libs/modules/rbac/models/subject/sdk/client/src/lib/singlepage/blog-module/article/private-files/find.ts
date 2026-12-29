"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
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
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps =
  IServerProps["IBlogModuleArticleFindByIdPrivateFileFindProps"];
export type IResult =
  IServerResult["IBlogModuleArticleFindByIdPrivateFileFindResult"];
export function action(props: IProps) {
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
      api.blogModuleArticleFindByIdPrivateFileFind({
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
