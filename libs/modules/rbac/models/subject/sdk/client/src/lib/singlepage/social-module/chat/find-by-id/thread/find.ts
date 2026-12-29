"use client";

import { chatHistoryTopics } from "@sps/rbac/models/subject/sdk/model/src/lib/chat-access";

import { route, clientHost } from "@sps/rbac/models/subject/sdk/model";
import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { STALE_TIME } from "@sps/shared-utils";
import { useEffect } from "react";

export type IProps =
  IParentProps["ISocialModuleChatFindByIdThreadFindProps"] & {
    reactQueryOptions?: Partial<UseQueryOptions<any>>;
    mute?: boolean;
  };

export type IResult =
  IParentResult["ISocialModuleChatFindByIdThreadFindResult"];

export function action(props: IProps) {
  const queryKey = `${route}/${props.id}/social-module/chats/${props.socialModuleChatId}/threads`;
  const topics = [
    ...chatHistoryTopics,
    `social.chats.${props.socialModuleChatId}.threads`,
    `social.chats.${props.socialModuleChatId}.messages`,
    `rbac.subjects.${props.id}.social-read`,
    "social.messages",
    "social.profiles-to-messages",
    "social.chats-to-messages",
    "social.threads-to-messages",
    "social.threads",
    "social.chats-to-threads",
    "social.threads-to-crm-module-tasks",
    "social.threads-to-ecommerce-module-products",
    "ecommerce.products",
  ];
  // Merge caller meta last but never let it clobber topics (issue #195): a
  // project passing reactQueryOptions.meta must not silently drop the realtime
  // topic subscription.
  const { meta: userMeta, ...restReactQueryOptions } =
    props.reactQueryOptions ?? {};

  useEffect(() => {
    const unsubscribe = subscription(queryKey, queryClient);
    return unsubscribe;
  }, [queryKey]);

  return useQuery<IResult>({
    queryKey: consistencyQueryKey(queryKey, props.params, clientHost),
    meta: {
      ...(userMeta ?? {}),
      topics,
    },
    queryFn: async () => {
      const result = await api.socialModuleChatFindByIdThreadFind({
        ...props,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
        host: clientHost,
      });

      return result;
    },
    select(data) {
      globalActionsStore.getState().addAction({
        type: "query",
        name: `${route}/${props.id}/social-module/chats/${props.socialModuleChatId}/threads`,
        props: this,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    staleTime: STALE_TIME,
    ...restReactQueryOptions,
  });
}
