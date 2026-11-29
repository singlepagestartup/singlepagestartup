"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  agentServicesCatalogPath,
  clientHost,
  route,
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
  agentServicesConversationsPath,
  type IAgentServicesCommandProps,
  type IAgentServicesCustomerRequest,
  type IAgentServicesRequest,
} from "../../../../../../server/src/lib/singlepage/ecommerce-module/agent-services";

export function agentServicesCatalog(
  props: IAgentServicesRequest & { enabled?: boolean } = {},
) {
  const path = `${route}${agentServicesCatalogPath}`;
  const host = props.host ?? clientHost;
  useEffect(() => subscription(path, queryClient), [path]);
  return useQuery({
    queryKey: consistencyQueryKey(path, undefined, host),
    enabled: props.enabled !== false,
    retry: false,
    meta: {
      topics: [
        "crm.funnels",
        "ecommerce.stores",
        "ecommerce.products",
        "ecommerce.stores-to-products",
        "ecommerce.categories",
        "ecommerce.categories-to-products",
        "ecommerce.stores-to-products-to-attributes",
        "ecommerce.stores-to-attributes",
        "ecommerce.products-to-attributes",
        "ecommerce.attributes",
        "ecommerce.attribute-keys-to-attributes",
        "ecommerce.attribute-keys",
        "ecommerce.attributes-to-billing-module-currencies",
        "billing.currencies",
      ],
    },
    queryFn: ({ signal }) =>
      api.agentServicesCatalog({
        ...props,
        host,
        options: { ...props.options, signal },
      }),
  });
}

export function agentServicesConversations(
  props: IAgentServicesCustomerRequest & { enabled?: boolean },
) {
  const path = agentServicesConversationsPath(props.id);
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
        "crm.tasks",
        "social.chats-to-crm-module-tasks",
        "social.threads",
      ],
    },
    queryFn: ({ signal }) =>
      api.agentServicesConversations({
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

export function changeAgentServices() {
  return useMutation({
    mutationKey: [agentServicesConversationsPath(":id")],
    mutationFn: (props: IAgentServicesCommandProps) =>
      api.changeAgentServices({
        ...props,
        host: props.host ?? clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    onSuccess: async (result, { id, data }) => {
      const paths = [agentServicesConversationsPath(id)];
      if (result.view?.orderId || result.conversation?.orderId) {
        paths.push(`${route}/${id}/ecommerce-module/orders`);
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
        paths.map((path) => invalidateRouteQueries(queryClient, path)),
      );
    },
  });
}
