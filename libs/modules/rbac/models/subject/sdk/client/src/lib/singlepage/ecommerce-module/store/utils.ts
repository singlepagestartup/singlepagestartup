"use client";
import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createId } from "@paralleldrive/cuid2";
import {
  clientHost,
  ecommerceModuleStoreListPath,
  ecommerceModuleStorePath,
} from "@sps/rbac/models/subject/sdk/model";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  consistencyQueryKey,
  invalidateRouteQueries,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import type { NextRequestOptions } from "@sps/shared-utils";

const topics = [
  "rbac.subjects",
  "rbac.subjects-to-ecommerce-module-stores",
  "rbac.subjects-to-social-module-profiles",
  "ecommerce.stores",
  "ecommerce.products",
  "ecommerce.stores-to-products",
  "ecommerce.orders",
  "crm.funnels",
  "crm.tasks",
  "crm.tasks-to-stages",
  "crm.stages",
  "crm.funnels-to-stages",
  "crm.funnels-to-tasks",
  "ecommerce.stores-to-products-to-crm-module-tasks",
  "ecommerce.orders-to-crm-module-tasks",
  "rbac.subjects-to-crm-module-tasks",
  "rbac.subjects-to-ecommerce-module-products",
  "social.chats-to-crm-module-tasks",
  "social.threads",
  "social.chats",
  "social.chats-to-threads",
  "social.profiles",
  "social.profiles-to-skills",
  "billing.transactions",
  "rbac.subjects-to-billing-module-transactions",
  "rbac.executions-to-billing-module-transactions",
  "rbac.executions-to-crm-module-tasks-to-stages",
  "billing.transactions-to-transactions",
];

export interface IRequest {
  id: string;
  params?: object;
  options?: Partial<NextRequestOptions>;
  host?: string;
}

export interface IQueryOptions {
  reactQueryOptions?: { enabled?: boolean };
}

export function useStoreQuery<P extends IRequest, T>(
  key: string,
  props: P & IQueryOptions,
  read: (props: P) => Promise<T>,
  enabled: boolean,
  additionalTopics: string[] = [],
) {
  useEffect(() => subscription(key, queryClient), [key]);
  return useQuery<T>({
    enabled:
      Boolean(props.id) &&
      enabled &&
      props.reactQueryOptions?.enabled !== false,
    queryKey: consistencyQueryKey(key, props.params, clientHost),
    meta: { topics: [...topics, ...additionalTopics] },
    queryFn: ({ signal }) =>
      read({
        ...props,
        host: clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
          signal,
        },
      }),
  });
}

export function useStoreMutation<
  TInput extends { storeId: string },
  TResult extends { kind: string; data: { id: string } },
>(
  write: (
    props: IRequest & { data: TInput; params?: undefined },
  ) => Promise<TResult>,
  path: (id: string, data: TInput) => string,
  afterWrite?: (
    result: TResult,
    props: { id: string; data: TInput },
  ) => void | Promise<unknown>,
) {
  return useMutation({
    mutationFn: (props: IRequest & { data: TInput; params?: undefined }) =>
      write({
        ...props,
        host: clientHost,
        options: {
          ...props.options,
          headers: saturateHeaders(props.options?.headers),
        },
      }),
    async onSuccess(result: TResult, { id, data }) {
      globalActionsStore.getState().addAction({
        type: "mutation",
        name: path(id, data),
        props: { kind: result.kind },
        result: { kind: result.kind, id: result.data.id },
        timestamp: Date.now(),
        requestId: createId(),
      });

      const extra = afterWrite?.(result, { id, data });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [ecommerceModuleStoreListPath({ id })],
        }),
        invalidateRouteQueries(
          queryClient,
          ecommerceModuleStorePath({
            id,
            ecommerceModuleStoreId: data.storeId,
          }),
        ),
        extra,
      ]);
    },
  });
}
