import type {
  ISelectSchema,
  IPaymentAllocationSelection,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
export type IModel = ISelectSchema & IPaymentAllocationSelection;
export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
  type IPurchaseSnapshot,
  walletCheckoutVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/ecommerce/orders-to-billing-module-payment-intents";
export const variants = ["default", "hidden"] as const;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
