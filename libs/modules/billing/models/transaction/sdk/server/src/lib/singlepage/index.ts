import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type ITransactionDetails,
} from "@sps/billing/models/transaction/sdk/model";

export const api = {
  findAdminRecords: factory<ITransactionDetails>({
    host: API_SERVICE_URL,
    route: adminRecordsRoute,
    options: { cache: "no-store" },
  }).find,
};
