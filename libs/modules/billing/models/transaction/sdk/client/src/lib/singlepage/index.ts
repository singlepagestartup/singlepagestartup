"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  type IModel,
  type IModelPopulate,
  populateRoute,
  type ITransactionReceipt,
  receiptRoute,
  route,
  clientHost,
  query,
  options,
} from "@sps/billing/models/transaction/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

const populate = factory<IModelPopulate>({
  host: clientHost,
  route: populateRoute,
  queryClient,
});

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  findPopulate: populate.find,
  findByIdPopulate: populate.findById,
  findByIdReceipt: factory<ITransactionReceipt>({
    host: clientHost,
    route: receiptRoute,
    queryClient,
  }).findById,
};
