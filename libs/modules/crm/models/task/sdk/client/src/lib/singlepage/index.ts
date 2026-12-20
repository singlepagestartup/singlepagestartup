"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  adminRecordsRoute,
  type IAdminRecord,
  route,
  clientHost,
  query,
  options,
} from "@sps/crm/models/task/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const { find: useAdminRecords } = factory<IAdminRecord>({
  host: clientHost,
  route: adminRecordsRoute,
  queryClient,
});

export const api = {
  ...factory<IAdminRecord>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  findAdminRecords: useAdminRecords,
};
