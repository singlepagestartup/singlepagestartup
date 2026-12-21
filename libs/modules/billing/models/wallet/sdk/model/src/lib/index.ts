import type { IModel as ICurrency } from "@sps/billing/models/currency/sdk/model";
import type {
  IModelPopulate as ITransactionPopulate,
  IWalletHistoryOperation,
} from "@sps/billing/models/transaction/sdk/model";
import type { IModel as IWalletsToCurrencies } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
import type { ISelectSchema } from "@sps/billing/models/wallet/backend/repository/database";
export {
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
export const populateRoute = `${route}/populate`;
export const statementRoute = `${route}/statement`;
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

export type IModel = ISelectSchema;

export interface IModelPopulate extends IModel {
  walletsToCurrencies: IWalletsToCurrencies[];
  currencies: ICurrency[];
  transactions: ITransactionPopulate[];
  nextCursor: string | null;
}

export interface IWalletBalance {
  currencyId: string;
  total: string;
  held: string;
  available: string;
}

export interface IWalletStatement {
  wallet: IModel;
  balances: IWalletBalance[];
  currencies: ICurrency[];
  operations: IWalletHistoryOperation[];
  nextCursor: string | null;
}
