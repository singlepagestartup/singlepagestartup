import { factory } from "@sps/shared-frontend-server-api";
import {
  type IAdminRecord,
  route,
  serverHost,
  query,
  adminRecordsRoute,
} from "@sps/crm/models/task/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IAdminRecord>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords: factory<IAdminRecord>({
    route: adminRecordsRoute,
    host: serverHost,
    options: { cache: "no-store" },
  }).find,
};
