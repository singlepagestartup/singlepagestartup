export {
  type ISelectSchema as IModel,
  type IInsertSchema,
  insertSchema,
  outputSchema as selectSchema,
} from "@sps/rbac/models/identity/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/rbac/identities";
export * from "./variants";
export const providers = ["email_and_password", "telegram"];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
