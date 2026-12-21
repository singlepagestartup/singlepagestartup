"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  route,
  type IModel,
  clientHost,
  query,
  options,
} from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks-to-stages/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
};
