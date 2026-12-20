"use client";

import { useEffect } from "react";
import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import {
  route,
  clientHost,
} from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import { toast } from "sonner";
import { globalActionsStore } from "@sps/shared-frontend-client-store";
import { createId } from "@paralleldrive/cuid2";
import {
  api,
  type IProps as IParentProps,
  type IResult as IParentResult,
} from "@sps/ecommerce/relations/orders-to-products/sdk/server";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import {
  queryClient,
  subscription,
  consistencyQueryKey,
} from "@sps/shared-frontend-client-api";

export type IProps = IParentProps["ITotalProps"] & {
  reactQueryOptions?: Partial<UseQueryOptions<any>>;
};

export type IResult = IParentResult["ITotalResult"];

export function action(props: IProps) {
  const path = `${route}/${props.id}/total`;
  useEffect(() => subscription(path, queryClient), [path]);
  const { meta, ...queryOptions } = props.reactQueryOptions ?? {};

  return useQuery<IResult>({
    queryKey: consistencyQueryKey(path, props.params, clientHost),
    meta: {
      ...meta,
      topics: [
        ...new Set([
          ...(Array.isArray(meta?.topics) ? meta.topics : []),
          "ecommerce.orders",
          "ecommerce.orders-to-products",
          "ecommerce.products",
          "ecommerce.products-to-attributes",
          "ecommerce.attribute-keys",
          "ecommerce.attribute-keys-to-attributes",
          "ecommerce.attributes",
          "ecommerce.attributes-to-billing-module-currencies",
          "billing.currencies",
          "ecommerce.stores-to-products",
          "ecommerce.stores-to-products-to-attributes",
          "ecommerce.orders-to-products-to-stores-to-products",
          "ecommerce.orders-to-products-to-orders-to-products",
        ]),
      ],
    },
    queryFn: async () => {
      try {
        const result = await api.total({
          ...props,
          options: {
            ...props.options,
            headers: saturateHeaders(props.options?.headers),
          },
          host: clientHost,
        });

        return result;
      } catch (error: any) {
        toast.error(error.message);

        throw error;
      }
    },
    select(data) {
      globalActionsStore.getState().addAction({
        type: "query",
        name: `${route}/${props.id}/total`,
        props: this,
        result: data,
        timestamp: Date.now(),
        requestId: createId(),
      });

      return data;
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    ...queryOptions,
  });
}
