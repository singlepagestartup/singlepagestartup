"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  populateRoute,
  clientHost,
  type IModel,
  type IWalletPopulate,
  route,
  query,
  options,
} from "@sps/billing/models/wallet/sdk/model";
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
  findByIdPopulate: factory<IWalletPopulate>({
    host: clientHost,
    route: populateRoute,
    queryClient,
  }).findById,
};
