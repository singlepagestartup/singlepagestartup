"use client";

import {
  type IAdminRecord,
  type IModel,
  adminRecordsRoute,
  route,
  clientHost,
  options,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import { factory, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

const crudApi = factory<IModel>({
  queryClient,
  route,
  host: clientHost,
  options,
});

export const { find: useAdminRecords, delete: useDeleteAdminRecord } =
  factory<IAdminRecord>({
    host: clientHost,
    route: adminRecordsRoute,
    silentFindErrorStatuses: [403],
    showDeleteErrorToast: false,
    queryClient,
  });

export const api = {
  ...crudApi,
  findAdminRecords: useAdminRecords,
  deleteAdminRecord: useDeleteAdminRecord,
};
