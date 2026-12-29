import type { IModel as ICurrency } from "@sps/billing/models/currency/sdk/model";
import type { IModel as ITransactionsToWallets } from "@sps/billing/relations/transactions-to-wallets/sdk/model";
import type { IModel as ITransactionsToCurrencies } from "@sps/billing/relations/transactions-to-currencies/sdk/model";
import type { IModel as ITransactionsToTransactions } from "@sps/billing/relations/transactions-to-transactions/sdk/model";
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

export interface IAccountingTransfer {
  senderWalletId: string;
  recipientWalletId: string;
  currencyId: string;
  amount: string;
  purpose: string;
  operationKey: string;
  fee?: { recipientWalletId: string; amount: string };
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

/** Adjacent transactions include their wallet and currency links. Wallet IDs are the cycle boundary. */
export interface IModelPopulate extends IModel {
  transactionsToWallets: ITransactionsToWallets[];
  transactionsToCurrencies: ITransactionsToCurrencies[];
  currencies: ICurrency[];
  transactionsToTransactions: ITransactionsToTransactions[];
  transactions: IModel[];
}

export type ITransactionReceipt = Omit<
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

export interface IWalletOperationMovement {
  transactionId: string;
  currencyId: string;
  amount: string;
  direction: "debit" | "credit";
  counterpartyWalletId: string | null;
}

export interface IWalletHistoryOperation {
  id: IModel["id"];
  kind: IModel["kind"];
  state: IModel["state"];
  purpose: IModel["purpose"];
  operationType: IModel["operationType"];
  createdAt: string;
  currencyId: string | null;
  amount: string | null;
  movements: IWalletOperationMovement[];
}

export {
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/billing/models/transaction/backend/repository/database";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/billing/transactions";
export const populateRoute = `${route}/populate`;
export const receiptRoute = `${route}/receipts`;
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
