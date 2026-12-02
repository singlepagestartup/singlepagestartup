import { factory } from "@sps/shared-frontend-server-api";
import {
  adminRecordsRoute,
  serverHost,
  type IModel,
  type IWalletAdminRecord,
} from "@sps/billing/models/wallet/sdk/model";

const config = {
  host: serverHost,
  route: adminRecordsRoute,
  options: { cache: "no-store" } as const,
};

export const { find: adminRecords } = factory<IModel>(config);
export const { findById: adminRecord } = factory<IWalletAdminRecord>(config);
