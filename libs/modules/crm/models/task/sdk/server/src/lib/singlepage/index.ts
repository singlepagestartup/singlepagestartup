import { factory } from "@sps/shared-frontend-server-api";
import {
  type ITaskRecord,
  route,
  serverHost,
  query,
} from "@sps/crm/models/task/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<ITaskRecord>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
};
