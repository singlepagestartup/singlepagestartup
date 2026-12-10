"use client";
import { useQuery } from "@tanstack/react-query";
import {
  api,
  type IProps as ServerProps,
  type IResult as ServerResult,
} from "@sps/rbac/models/subject/sdk/server";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { consistencyQueryKey } from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps =
  ServerProps["ISocialModuleChatFindByIdThreadPresenceProps"] & {
    participantProfileId: string;
  };
export type IResult =
  ServerResult["ISocialModuleChatFindByIdThreadPresenceResult"];

export function action({ participantProfileId, ...scope }: IProps) {
  const path = `${route}/${scope.id}/social-module/profiles/${scope.socialModuleProfileId}/chats/${scope.socialModuleChatId}/threads/${scope.socialModuleThreadId}/presence`;
  return useQuery({
    queryKey: consistencyQueryKey(path, undefined, clientHost),
    queryFn: ({ signal }) =>
      api.socialModuleChatFindByIdThreadPresence({
        ...scope,
        host: clientHost,
        options: { signal, headers: saturateHeaders(scope.options?.headers) },
      }),
    select: (statuses: IResult) => statuses[participantProfileId],
    refetchInterval: 10000,
    refetchOnWindowFocus: "always",
    staleTime: 5000,
    gcTime: 0,
    retry: false,
  });
}
