import type { ISelectSchema } from "@sps/billing/models/transaction/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export type IWalletOperationType = NonNullable<ISelectSchema["operationType"]>;

export interface ISettlementTerms {
  workAmount: string;
  providerAmount?: string;
}

export interface IWalletMovement {
  fromWalletId: string;
  toWalletId: string;
  currencyId: string;
  amount: string;
  chargeId?: string;
}

export interface IWalletCharge {
  id: string;
  currencyId: string;
  amount: string;
  payerWalletId?: string;
  recipientWalletId?: string;
  providerConfirmation?: string;
}

export interface IWalletPosting {
  operationType: IWalletOperationType;
  operationKey: string;
  purpose: string;
  senderWalletId: string;
  recipientWalletId: string;
  currencyId: string;
  amount: string;
  movements: IWalletMovement[];
  charges: IWalletCharge[];
}

export interface IWalletPostingReceipt extends IWalletPosting {
  currencyPrecisions: Record<string, number>;
  totals: Array<{
    walletId: string;
    currencyId: string;
    debited: string;
    credited: string;
    net: string;
  }>;
}

export type IModel = ISelectSchema;

export type ITransactionDetails = Omit<
  IModel,
  | "workAmount"
  | "providerAmount"
  | "chargeLabel"
  | "providerConfirmation"
  | "provider"
  | "providerInvoicePaymentId"
  | "providerChargeId"
  | "providerBalanceTransactionId"
> & {
  currencyId: string;
  fundingPrecision: number | null;
  settlement: ISettlementTerms | null;
  walletPosting: IWalletPostingReceipt | null;
  chargeLabel?: string;
  provider?: string;
  providerInvoicePaymentId?: string;
  providerChargeId?: string;
  providerBalanceTransactionId?: string;
  providerConfirmation?: string;
};

export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/billing/models/transaction/backend/repository/database";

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
