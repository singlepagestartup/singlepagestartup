"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  clientHost,
  route,
  type IStorefrontResult,
} from "@sps/rbac/models/subject/sdk/model";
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
  type IStorefrontDialogProps,
  type IStorefrontOpenConsultationProps,
  type IStorefrontOrderProductProps,
  type IStorefrontOrderRecommendationProps,
  type IStorefrontDialogOrderProps,
  type IStorefrontResumeProps,
  type IStorefrontExitProps,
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
        "social.chats-to-threads",
        "social.threads-to-crm-module-tasks",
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

interface IStorefrontMutation<T extends IStorefrontCustomerRequest> {
  method: "POST" | "PATCH" | "DELETE";
  path: string;
  execute: (props: T) => Promise<IStorefrontResult>;
  previousThread?: (props: T) => string | undefined;
}

function useConversationWrite<T extends IStorefrontCustomerRequest>(
  action: IStorefrontMutation<T>,
) {
  return useMutation<IStorefrontResult, Error, T>({
    mutationKey: [
      storefrontConversationsPath(":id") + action.path,
      action.method,
    ],
    mutationFn: (props) =>
      action.execute({
        ...props,
        host: props.host ?? clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    onSuccess: async (result, variables) => {
      const { id, storeId } = variables;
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
      if (action.previousThread && result.conversation) {
        const threads = new Set([result.conversation.threadId]);
        const previous = action.previousThread(variables);
        if (previous) threads.add(previous);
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

export function storefrontDialog() {
  return useConversationWrite<IStorefrontDialogProps>({
    method: "POST",
    path: "/dialog",
    execute: api.storefrontDialog,
    previousThread: ({ data }) =>
      data.turn.kind === "start" ? undefined : data.turn.threadId,
  });
}

export function storefrontOpenConsultation() {
  return useConversationWrite<IStorefrontOpenConsultationProps>({
    method: "POST",
    path: "/consultations",
    execute: api.storefrontOpenConsultation,
  });
}

export function storefrontOrderProduct() {
  return useConversationWrite<IStorefrontOrderProductProps>({
    method: "POST",
    path: "/products/:productId/orders",
    execute: api.storefrontOrderProduct,
  });
}

export function storefrontOrderRecommendation() {
  return useConversationWrite<IStorefrontOrderRecommendationProps>({
    method: "POST",
    path: "/messages/:messageId/products/:productId/orders",
    execute: api.storefrontOrderRecommendation,
  });
}

export function storefrontDialogOrder() {
  return useConversationWrite<IStorefrontDialogOrderProps>({
    method: "POST",
    path: "/messages/:messageId/products/:productId/order-replies",
    execute: api.storefrontDialogOrder,
    previousThread: ({ data }) => data.threadId,
  });
}

export function storefrontResume() {
  return useConversationWrite<IStorefrontResumeProps>({
    method: "PATCH",
    path: "/:taskId/selection",
    execute: api.storefrontResume,
  });
}

export function storefrontExit() {
  return useConversationWrite<IStorefrontExitProps>({
    method: "DELETE",
    path: "/selection",
    execute: api.storefrontExit,
  });
}
