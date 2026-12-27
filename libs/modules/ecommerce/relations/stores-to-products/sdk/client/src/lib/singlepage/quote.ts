"use client";
import { useEffect } from "react";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import {
  api,
  type IProps as IServerProps,
} from "@sps/ecommerce/relations/stores-to-products/sdk/server";
import {
  type IOfferQuote,
  clientHost,
  route,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export type IProps = IServerProps["IQuoteProps"] & {
  reactQueryOptions?: Partial<UseQueryOptions<IOfferQuote>>;
};
export function action(props: IProps) {
  const url = route + "/" + props.data.offerId + "/quote";
  useEffect(() => subscription(url, queryClient), [url]);
  return useQuery<IOfferQuote>({
    ...props.reactQueryOptions,
    queryKey: consistencyQueryKey(url, { ...props.data }, clientHost),
    meta: {
      ...props.reactQueryOptions?.meta,
      topics: [
        "ecommerce.products",
        "ecommerce.stores-to-products",
        "ecommerce.stores-to-products-to-attributes",
        "ecommerce.stores-to-products-to-stores-to-products",
        "ecommerce.stores-to-attributes",
        "ecommerce.attributes",
        "ecommerce.attributes-to-billing-module-currencies",
        "billing.currencies",
        "ecommerce.attribute-keys",
        "ecommerce.attribute-keys-to-attributes",
        "ecommerce.products-to-attributes",
        "ecommerce.orders-to-billing-module-payment-intents",
        "rbac.permissions",
        "rbac.roles-to-permissions",
        "rbac.subjects-to-roles",
        "rbac.roles",
      ],
    },
    queryFn: async ({ signal }) => {
      const headers = saturateHeaders(props.options?.headers);
      return api.quote({
        ...props,
        host: clientHost,
        options: { ...props.options, headers, signal },
      });
    },
  });
}
