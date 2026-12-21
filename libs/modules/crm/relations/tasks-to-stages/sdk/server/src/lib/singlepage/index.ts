import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/crm/relations/tasks-to-stages/sdk/model";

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
