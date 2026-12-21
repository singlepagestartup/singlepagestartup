"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  type IAdminRecord,
  route,
  clientHost,
  query,
  options,
} from "@sps/crm/models/task/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IAdminRecord>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
};
