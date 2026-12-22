import type { ISelectSchema } from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/billing/relations/wallets-to-currencies/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export type IModel = ISelectSchema;

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/billing/wallets-to-currencies";
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
