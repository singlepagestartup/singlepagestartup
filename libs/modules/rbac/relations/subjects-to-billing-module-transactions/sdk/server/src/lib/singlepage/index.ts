import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  type ISubjectTransactionParticipants,
  route,
  participantsRoute,
  serverHost,
  query,
} from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  /** @summary Read sender, recipient, advance recipient and store IDs for the selected Subject-to-transaction links. */
  findParticipants: factory<ISubjectTransactionParticipants>({
    route: participantsRoute,
    host: serverHost,
    options: { cache: "no-store" },
  }).find,
};
