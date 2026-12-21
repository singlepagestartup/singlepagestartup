"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  type IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/rbac/relations/executions-to-crm-module-tasks-to-stages/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
};
