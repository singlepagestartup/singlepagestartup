"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import {
  route,
  type IModel,
  type ISubjectTransactionParticipants,
  participantsRoute,
  clientHost,
  query,
  options,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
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
  findParticipants: factory<ISubjectTransactionParticipants>({
    queryClient,
    route: participantsRoute,
    host: clientHost,
  }).find,
};
