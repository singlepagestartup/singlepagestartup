"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type IAdminRecord,
} from "@sps/crm/models/task/sdk/model";

export const { find: useAdminRecords } = factory<IAdminRecord>({
  host: NEXT_PUBLIC_API_SERVICE_URL,
  route: adminRecordsRoute,
  queryClient,
});
