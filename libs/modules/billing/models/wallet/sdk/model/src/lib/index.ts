import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import type { ITransactionDetails as Transaction } from "@sps/billing/models/transaction/sdk/model";
import type { ISelectSchema as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
export {
  type ISelectSchema as IModel,
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/billing/models/wallet/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/billing/wallets";
export const adminRecordsRoute = `${route}/admin-records`;
export const variants = ["default", "hidden"] as const;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

export interface IWalletAdminBalance {
  currencyId: string;
  total: string;
  held: string;
  available: string;
}

export interface IWalletAdminMovement {
  currencyId: string;
  amount: string;
  direction: "debit" | "credit";
  counterpartyWalletId: string | null;
}

export interface IWalletAdminOperation extends Pick<
  Transaction,
  | "id"
  | "currencyId"
  | "kind"
  | "state"
  | "purpose"
  | "amount"
  | "operationType"
> {
  createdAt: string;
  movements: IWalletAdminMovement[];
}

export interface IWalletAdminRecord {
  wallet: Wallet;
  balances: IWalletAdminBalance[];
  currencies: Pick<Currency, "id" | "slug" | "title" | "symbol">[];
  operations: IWalletAdminOperation[];
  nextCursor: string | null;
}
