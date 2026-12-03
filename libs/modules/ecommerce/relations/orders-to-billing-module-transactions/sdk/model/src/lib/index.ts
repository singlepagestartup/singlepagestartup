import {
  allocationVariants,
  bankQuoteConfirmationVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
export {
  type ISelectSchema as IModel,
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/ecommerce/orders-to-billing-module-transactions";
export const adminRecordsRoute = `${route}/admin-records`;
export const variants = [
  "default",
  "hidden",
  bankQuoteConfirmationVariant,
  ...allocationVariants,
] as const;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
