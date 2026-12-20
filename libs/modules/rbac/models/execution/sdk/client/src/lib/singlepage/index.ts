"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  adminRecordsRoute,
  type IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/rbac/models/execution/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const {
  find: useAdminRecords,
  update: useUpdateAdminRecord,
  delete: useDeleteAdminRecord,
} = factory<IModel>({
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
  updateAdminRecord: useUpdateAdminRecord,
  deleteAdminRecord: useDeleteAdminRecord,
};
