"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { api } from "@sps/rbac/models/subject/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import {
  storefrontConversationsPath,
  type IStorefrontCommandProps,
  type IStorefrontCustomerRequest,
} from "../../../../../../server/src/lib/singlepage/ecommerce-module/storefront";

export function storefrontConversations(
  props: IStorefrontCustomerRequest & { enabled?: boolean },
) {
  const path = storefrontConversationsPath(props.id, props.storeId);
  const host = props.host ?? clientHost;
  const enabled = Boolean(props.id) && props.enabled !== false;
  useEffect(
    () => (enabled ? subscription(path, queryClient) : undefined),
    [path, enabled],
  );
  return useQuery({
    queryKey: consistencyQueryKey(path, undefined, host),
    enabled,
    retry: false,
    meta: {
      topics: [
        "ecommerce.stores",
        "crm.tasks",
        "social.chats-to-crm-module-tasks",
        "social.threads",
      ],
    },
    queryFn: ({ signal }) =>
      api.storefrontConversations({
        ...props,
        host,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
          signal,
        },
      }),
  });
}

export function changeStorefrontConversation() {
  return useMutation({
    mutationKey: [storefrontConversationsPath(":id")],
    mutationFn: (props: IStorefrontCommandProps) =>
      api.changeStorefrontConversation({
        ...props,
        host: props.host ?? clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    onSuccess: async (result, { id, data, storeId }) => {
      const paths = new Set([
        storefrontConversationsPath(id, storeId),
        storefrontConversationsPath(id),
      ]);
      const selectedStoreId =
        result.conversation?.storeId ?? result.view?.storeId;
      if (selectedStoreId)
        paths.add(storefrontConversationsPath(id, selectedStoreId));
      if (result.view?.orderId || result.conversation?.orderId) {
        paths.add(`${route}/${id}/ecommerce-module/orders`);
      }
      if (data.operation === "dialog" && result.conversation) {
        const threads = new Set([result.conversation.threadId]);
        if (data.turn.kind !== "start" && data.turn.threadId) {
          threads.add(data.turn.threadId);
        }
        const subjectPrefix = `${route}/${id}/social-module/profiles/`;
        const suffixes = Array.from(
          threads,
          (threadId) => `/threads/${threadId}/messages`,
        );
        await queryClient.invalidateQueries({
          predicate: ({ queryKey: [path] }) =>
            typeof path === "string" &&
            path.startsWith(subjectPrefix) &&
            suffixes.some((suffix) => path.endsWith(suffix)),
        });
      }
      await Promise.all(
        Array.from(paths, (path) => invalidateRouteQueries(queryClient, path)),
      );
    },
  });
}
