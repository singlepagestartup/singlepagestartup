"use client";

import {
  type IModel,
  route,
  clientHost,
  options,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";
import { factory, queryClient } from "@sps/shared-frontend-client-api";

export type IProps = {};

export type IResult = {};

export const api = factory<IModel>({
  queryClient,
  route,
  host: clientHost,
  options,
});
