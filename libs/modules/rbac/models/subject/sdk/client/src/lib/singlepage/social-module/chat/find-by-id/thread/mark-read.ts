"use client";

import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import {
  api,
  type IProps as ServerProps,
  type IResult as ServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { queryClient } from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { useMutation } from "@tanstack/react-query";

type MutationProps =
  ServerProps["ISocialModuleChatFindByIdThreadMarkReadProps"];
export interface IProps {
  id: string;
  socialModuleChatId: string;
  socialModuleThreadId: string;
}

export type IResult =
  ServerResult["ISocialModuleChatFindByIdThreadMarkReadResult"];

export function action(props: IProps) {
  const subjectRoute = `${route}/${props.id}/social-module`;
  const threadListRoute = `${subjectRoute}/chats/${props.socialModuleChatId}/threads`;
  const readRoute = `${threadListRoute}/${props.socialModuleThreadId}/read`;
  return useMutation<IResult, Error, MutationProps>({
    mutationKey: [readRoute],
    retry(count, error) {
      return count < 2 && (!("status" in error) || Number(error.status) >= 500);
    },
    scope: { id: threadListRoute },
    mutationFn: (variables) =>
      api.socialModuleChatFindByIdThreadMarkRead({
        ...variables,
        host: clientHost,
        options: {
          ...variables.options,
          headers: saturateHeaders(variables.options?.headers),
        },
      }),
    onSuccess(data, variables) {
      const profileId = variables.data.profileId;
      for (const query of queryClient
        .getQueryCache()
        .findAll({ queryKey: [threadListRoute] })) {
        const search = query.queryKey[1];
        const reader =
          typeof search === "string"
            ? new URLSearchParams(search).get("profileId")
            : null;
        if ((reader ?? undefined) !== profileId) {
          if (!reader)
            void queryClient.invalidateQueries({
              queryKey: query.queryKey,
              exact: true,
            });
          continue;
        }
        queryClient.setQueryData<Array<{ id: string; unreadCount: number }>>(
          query.queryKey,
          (rows) =>
            rows?.map((row) =>
              row.id === data.threadId
                ? { ...row, unreadCount: data.unreadCount }
                : row,
            ),
        );
      }
      const activeProfileChats = `${subjectRoute}/profiles/${profileId}/chats`;
      for (const query of queryClient.getQueryCache().getAll()) {
        const [path, search] = query.queryKey;
        if (
          typeof path !== "string" ||
          !path.startsWith(`${subjectRoute}/profiles/`) ||
          !path.endsWith("/chats")
        )
          continue;
        const aggregate =
          typeof search === "string" &&
          new URLSearchParams(search).get("includeSubjectProfiles") === "true";
        if (aggregate || !profileId) {
          void queryClient.invalidateQueries({
            queryKey: query.queryKey,
            exact: true,
          });
        } else if (path === activeProfileChats) {
          queryClient.setQueryData<Array<{ id: string; unreadCount: number }>>(
            query.queryKey,
            (rows) =>
              rows?.map((row) =>
                row.id === props.socialModuleChatId
                  ? { ...row, unreadCount: data.chatUnreadCount }
                  : row,
              ),
          );
        }
      }
    },
  });
}
