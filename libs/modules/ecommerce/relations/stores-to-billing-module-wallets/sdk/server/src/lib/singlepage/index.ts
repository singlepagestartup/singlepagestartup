import { factory } from "@sps/shared-frontend-server-api";
import {
  route,
  adminRecordsRoute,
  IModel,
  serverHost,
  options,
} from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({ route, host: serverHost, options }),
  findAdminRecords: factory<IModel>({
    route: adminRecordsRoute,
    options: { cache: "no-store" },
    host: serverHost,
  }).find,
};
