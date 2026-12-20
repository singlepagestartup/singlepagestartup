"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  route,
  type IModel,
  clientHost,
  query,
  options,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const { find: useAdminRecords } = factory<IModel>({
  host: clientHost,
  route: route + "/admin-records",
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
};
