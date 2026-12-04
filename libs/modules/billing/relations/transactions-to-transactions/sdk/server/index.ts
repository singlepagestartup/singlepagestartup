import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type IModel,
} from "@sps/billing/relations/transactions-to-transactions/sdk/model";

export const api = {
  findAdminRecords: factory<IModel>({
    host: API_SERVICE_URL,
    route: adminRecordsRoute,
    options: { cache: "no-store" },
  }).find,
};
