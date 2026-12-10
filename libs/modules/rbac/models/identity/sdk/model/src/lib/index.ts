import type { z } from "zod";
import type { outputSchema } from "@sps/rbac/models/identity/backend/repository/database";
export {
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
export const variants = ["hidden", "default"];
export const providers = ["email_and_password", "telegram"];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

/** Identity credentials are write-only across HTTP and MCP, including for operators. */
export type IModel = z.infer<typeof outputSchema>;
