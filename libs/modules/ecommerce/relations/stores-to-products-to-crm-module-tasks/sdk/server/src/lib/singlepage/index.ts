import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/ecommerce/relations/stores-to-products-to-crm-module-tasks/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
};
