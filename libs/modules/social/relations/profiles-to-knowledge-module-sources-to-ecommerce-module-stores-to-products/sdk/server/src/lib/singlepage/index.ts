import { factory } from "@sps/shared-frontend-server-api";
import {
  route,
  type IModel,
  serverHost,
  query,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/sdk/model";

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
