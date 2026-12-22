"use client";

import {
  IModel,
  route,
  clientHost,
  options,
} from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import {
  factory,
  queryClient,
  invalidateRouteQueries,
} from "@sps/shared-frontend-client-api";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import {
  action as total,
  type IProps as ITotalProps,
  type IResult as ITotalResult,
} from "./total";

export type IProps = {
  ITotalProps: ITotalProps;
};

export type IResult = {
  ITotalResult: ITotalResult;
};

const baseApi = factory<IModel>({
  queryClient,
  route,
  host: clientHost,
  options,
});

export const api = {
  ...baseApi,
  update(props?: Parameters<typeof baseApi.update>[0]) {
    const { onSuccess, ...queryOptions } = props?.reactQueryOptions ?? {};
    type TUpdateOptions = NonNullable<
      Parameters<ReturnType<typeof baseApi.update>["mutate"]>[1]
    >;
    const onTotalUpdate: NonNullable<TUpdateOptions["onSuccess"]> = async (
      data,
      ...args
    ) => {
      if (data?.id) {
        await invalidateRouteQueries(queryClient, `${route}/${data.id}/total`);
      }
      await onSuccess?.(data, ...args);
    };
    return baseApi.update({
      id: props?.id,
      ...props,
      reactQueryOptions: {
        ...queryOptions,
        onSuccess: onTotalUpdate,
      },
    });
  },
  total,
};
