"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type ITransactionDetails,
} from "@sps/billing/models/transaction/sdk/model";

export const { find: useAdminRecords } = factory<ITransactionDetails>({
  host: NEXT_PUBLIC_API_SERVICE_URL,
  route: adminRecordsRoute,
  queryClient,
});

export { Provider } from "@sps/shared-frontend-client-api";
