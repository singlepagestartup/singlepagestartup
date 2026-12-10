"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  adminRecordsRoute,
  clientHost,
  type IModel,
  type IWalletAdminRecord,
} from "@sps/billing/models/wallet/sdk/model";

const config = { host: clientHost, route: adminRecordsRoute, queryClient };

export const { find: useAdminRecords } = factory<IModel>(config);
export const { findById: useAdminRecord } = factory<IWalletAdminRecord>(config);
export { Provider } from "@sps/shared-frontend-client-api";
