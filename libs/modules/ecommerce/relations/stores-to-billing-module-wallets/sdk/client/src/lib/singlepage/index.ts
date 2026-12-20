"use client";

import {
  IModel,
  route,
  adminRecordsRoute,
  clientHost,
  options,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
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

export const { find: useAdminRecords } = factory<IModel>({
  queryClient,
  host: clientHost,
  route: adminRecordsRoute,
});

export const api = {
  ...crudApi,
  findAdminRecords: useAdminRecords,
};
