import { factory } from "@sps/shared-frontend-server-api";
import {
  adminRecordsRoute,
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/billing/relations/transactions-to-transactions/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords: factory<IModel>({
    host: serverHost,
    route: adminRecordsRoute,
    options: { cache: "no-store" },
  }).find,
};
