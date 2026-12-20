import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/ecommerce/relations/stores-to-products-to-crm-module-funnels/sdk/model";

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
    route: route + "/admin-records",
    host: serverHost,
    options: { cache: "no-store" },
  }).find,
};
