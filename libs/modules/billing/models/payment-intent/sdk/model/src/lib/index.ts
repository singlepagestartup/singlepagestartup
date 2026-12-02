import type { z } from "zod";
import type { outputSchema } from "@sps/billing/models/payment-intent/backend/repository/database";
export type IModel = z.infer<typeof outputSchema>;
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
  outputSchema,
} from "@sps/billing/models/payment-intent/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";
export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/billing/payment-intents";
export const variants = ["hidden", "default"];
export const types = ["one_off", "subscription"];
export const intervals = ["day", "week", "four_weeks", "month", "year"];
export const statuses = [
  "processing",
  "requires_action",
  "requires_capture",
  "requires_confirmation",
  "requires_payment_method",
  "succeeded",
  "failed",
  "canceled",
  "requires_reconciliation",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
