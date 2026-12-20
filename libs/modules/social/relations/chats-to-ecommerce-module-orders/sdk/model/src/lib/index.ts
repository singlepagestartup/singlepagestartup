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
} from "@sps/social/relations/chats-to-ecommerce-module-orders/backend/repository/database";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const route = "/api/social/chats-to-ecommerce-module-orders";
export * from "./variants";
export const adminRecordsRoute = `${route}/admin-records`;
