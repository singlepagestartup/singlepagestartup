"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  adminRecordsRoute,
  clientHost,
  type IModel,
  type IWalletAdminRecord,
  route,
  query,
  options,
} from "@sps/billing/models/wallet/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

const config = { host: clientHost, route: adminRecordsRoute, queryClient };

export const { find: useAdminRecords } = factory<IModel>(config);
export const { findById: useAdminRecord } = factory<IWalletAdminRecord>(config);

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  findAdminRecords: useAdminRecords,
  findAdminRecord: useAdminRecord,
};
