import type {
  ISelectSchema,
  IPurchaseSnapshot,
} from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database";

/** Accepted purchase reconstructed from the stored terms and owning relations. */
export interface IPaymentAllocationSelection extends Omit<
  ISelectSchema,
  "purchaseSnapshot"
> {
  offerId: string | null;
  orderLineId: string | null;
  purchaseSnapshot: IPurchaseSnapshot | null;
}

export {
  type ISelectSchema as IModel,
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
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
