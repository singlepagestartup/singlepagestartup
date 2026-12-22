"use client";

import {
  IModel,
  route,
  storeProductsPath,
  clientHost,
  type IStoreProductsRequest,
  query,
  options,
} from "@sps/ecommerce/models/store/sdk/model";
import {
  factory,
  queryClient,
  consistencyQueryKey,
  subscription,
} from "@sps/shared-frontend-client-api";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

import { useQuery } from "@tanstack/react-query";
import { api } from "@sps/ecommerce/models/store/sdk/server";
import { useEffect } from "react";
export type IProps = {};

export type IResult = {};

function products(props: IStoreProductsRequest & { enabled?: boolean }) {
  const host = props.host ?? clientHost;
  const path = storeProductsPath(props.storeId);
  const enabled = props.enabled !== false;
  useEffect(
    () => (enabled ? subscription(path, queryClient) : undefined),
    [path, enabled],
  );
  return useQuery({
    queryKey: consistencyQueryKey(path, undefined, host),
    enabled,
    meta: {
      topics: [
        "ecommerce.stores",
        "ecommerce.products",
        "ecommerce.stores-to-products",
      ],
    },
    queryFn: ({ signal }) =>
      api.products({
        ...props,
        host,
        options: { ...props.options, signal },
      }),
  });
}

const clientApi = {
  products,
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
};

export { clientApi as api };
