import { factory } from "@sps/shared-frontend-server-api";
import {
  adminRecordsRoute,
  serverHost,
  type IModel,
  type IWalletAdminRecord,
  route,
  query,
} from "@sps/billing/models/wallet/sdk/model";

export type IProps = {};

export type IResult = {};

const config = {
  host: serverHost,
  route: adminRecordsRoute,
  options: { cache: "no-store" } as const,
};

export const { find: adminRecords } = factory<IModel>(config);
export const { findById: adminRecord } = factory<IWalletAdminRecord>(config);

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords: adminRecords,
  findAdminRecord: adminRecord,
};
