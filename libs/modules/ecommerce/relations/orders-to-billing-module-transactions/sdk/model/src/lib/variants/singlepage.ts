import {
  allocationVariants,
  bankQuoteConfirmationVariant,
} from "@sps/ecommerce/relations/orders-to-billing-module-transactions/backend/repository/database";

export const variants = [
  "default",
  "hidden",
  bankQuoteConfirmationVariant,
  ...allocationVariants,
  "work-funding",
] as const;
