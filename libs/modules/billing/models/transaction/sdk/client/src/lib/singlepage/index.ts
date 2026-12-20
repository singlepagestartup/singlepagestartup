"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  adminRecordsRoute,
  type ITransactionDetails,
  type IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/billing/models/transaction/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const { find: useAdminRecords } = factory<ITransactionDetails>({
  host: clientHost,
  route: adminRecordsRoute,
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
  findAdminRecords: useAdminRecords,
};
