import { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import {
  route,
  type IModel,
} from "@sps/social/relations/profiles-to-knowledge-module-sources-to-ecommerce-module-stores-to-products/sdk/model";

export const { find: findAdminRecords } = factory<IModel>({
  host: API_SERVICE_URL,
  route: route + "/admin-records",
  options: { cache: "no-store" },
});
