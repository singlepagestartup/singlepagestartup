"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  type IModel,
  type ITransactionDetails,
  receiptRoute,
  route,
  clientHost,
  query,
  options,
} from "@sps/billing/models/transaction/sdk/model";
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
  findByIdReceipt: factory<ITransactionDetails>({
    host: clientHost,
    route: receiptRoute,
    queryClient,
  }).findById,
};
