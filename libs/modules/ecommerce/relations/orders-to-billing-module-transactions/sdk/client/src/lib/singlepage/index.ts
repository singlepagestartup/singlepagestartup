"use client";

import {
  IModel,
  route,
  clientHost,
  options,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import { factory, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

const crudApi = factory<IModel>({
  queryClient,
  route,
  host: clientHost,
  options,
});

export const api = {
  ...crudApi,
};
