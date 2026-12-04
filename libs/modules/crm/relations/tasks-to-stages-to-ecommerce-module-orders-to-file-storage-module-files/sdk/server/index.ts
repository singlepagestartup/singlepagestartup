import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  route,
  type IModel,
} from "@sps/crm/relations/tasks-to-stages-to-ecommerce-module-orders-to-file-storage-module-files/sdk/model";

export const { find: findAdminRecords } = factory<IModel>({
  host: API_SERVICE_URL,
  route: route + "/admin-records",
  options: { cache: "no-store" },
});
