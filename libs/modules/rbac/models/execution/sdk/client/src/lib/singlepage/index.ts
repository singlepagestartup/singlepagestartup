"use client";

import { factory, queryClient } from "@sps/shared-frontend-client-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type IModel,
} from "@sps/rbac/models/execution/sdk/model";

export const {
  find: useAdminRecords,
  update: useUpdateAdminRecord,
  delete: useDeleteAdminRecord,
} = factory<IModel>({
  host: NEXT_PUBLIC_API_SERVICE_URL,
  route: adminRecordsRoute,
  queryClient,
});
