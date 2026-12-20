import { factory } from "@sps/shared-frontend-server-api";
import {
  adminRecordsRoute,
  type ITransactionDetails,
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/billing/models/transaction/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords: factory<ITransactionDetails>({
    host: serverHost,
    route: adminRecordsRoute,
    options: { cache: "no-store" },
  }).find,
};
