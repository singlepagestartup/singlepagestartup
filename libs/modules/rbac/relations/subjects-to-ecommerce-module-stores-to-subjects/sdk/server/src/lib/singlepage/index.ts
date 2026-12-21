import { factory } from "@sps/shared-frontend-server-api";
import {
  route,
  type IModel,
  serverHost,
  query,
} from "@sps/rbac/relations/subjects-to-ecommerce-module-stores-to-subjects/sdk/model";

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
