"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  route,
  type IModel,
  clientHost,
  query,
  options,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/sdk/model";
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
