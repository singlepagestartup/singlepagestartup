import { factory } from "@sps/shared-frontend-server-api";
import {
  route,
  type IModel,
  serverHost,
  query,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/model";

export type IProps = {};

export type IResult = {};

export const { find: findAdminRecords } = factory<IModel>({
  host: serverHost,
  route: route + "/admin-records",
  options: { cache: "no-store" },
});

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findAdminRecords,
};
