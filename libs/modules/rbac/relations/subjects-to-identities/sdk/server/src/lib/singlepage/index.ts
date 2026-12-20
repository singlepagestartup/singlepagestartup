import { factory } from "@sps/shared-frontend-server-api";
import {
  type IAdminRecord,
  adminRecordsRoute,
  route,
  IModel,
  serverHost,
  options,
} from "@sps/rbac/relations/subjects-to-identities/sdk/model";

export type IProps = {};

export type IResult = {};

const crudApi = factory<IModel>({
  route,
  host: serverHost,
  options,
});

export const { delete: deleteAdminRecord } = factory<IAdminRecord>({
  route: adminRecordsRoute,
  host: serverHost,
});

export const api = {
  ...crudApi,
  deleteAdminRecord,
};
