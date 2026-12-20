import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  type NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/crm/models/stage/backend/repository/database";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/crm/stages";
export * from "./variants";
export const adminRecordsRoute = route + "/admin-records";

export * from "./workflow";
