import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  route,
  serverHost,
  query,
  adminRecordsRoute,
} from "@sps/rbac/relations/subjects-to-social-module-chats/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords: factory<IModel>({
    route: adminRecordsRoute,
    host: serverHost,
    options: { cache: "no-store" },
  }).find,
};
