import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  adminRecordsRoute,
  type IModel,
} from "@sps/rbac/relations/subjects-to-work-attempts/sdk/model";

export const api = {
  findAdminRecords: factory<IModel>({
    host: API_SERVICE_URL,
    route: adminRecordsRoute,
  }).find,
};
