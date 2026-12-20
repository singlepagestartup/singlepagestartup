import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  route,
  type IModel,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files-to-crm-module-tasks-to-stages/sdk/model";

export const { find: findAdminRecords } = factory<IModel>({
  host: API_SERVICE_URL,
  route: route + "/admin-records",
  options: { cache: "no-store" },
});
