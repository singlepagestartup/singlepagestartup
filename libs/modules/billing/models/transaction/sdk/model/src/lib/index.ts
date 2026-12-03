import type {
  ISelectSchema,
  IWalletPostingReceipt,
} from "@sps/billing/models/transaction/backend/repository/database";
export type IModel = Omit<ISelectSchema, "walletPosting"> & {
  walletPosting: IWalletPostingReceipt | null;
};
export {
  type IWalletOperationType,
  type IWalletPosting,
  type IWalletPostingReceipt,
  type IWalletCharge,
  type IWalletMovement,
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/billing/models/transaction/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/billing/transactions";
export const adminRecordsRoute = `${route}/admin-records`;
export const variants = ["default", "hidden"] as const;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
