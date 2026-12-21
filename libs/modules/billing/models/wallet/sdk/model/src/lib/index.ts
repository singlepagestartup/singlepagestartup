import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import type { IWalletOperation } from "@sps/billing/models/transaction/sdk/model";
import type { IModel as WalletsToCurrencies } from "@sps/billing/relations/wallets-to-currencies/sdk/model";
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
export const populateRoute = `${route}/populate`;
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;

export interface IWalletBalance {
  currencyId: string;
  total: string;
  held: string;
  available: string;
}

export interface IWalletPopulate {
  wallet: Pick<
    Wallet,
    | "id"
    | "variant"
    | "createdAt"
    | "updatedAt"
    | "currencyMode"
    | "allowedCurrencyIds"
  >;
  balances: IWalletBalance[];
  walletsToCurrencies: Pick<
    WalletsToCurrencies,
    "id" | "walletId" | "currencyId" | "variant" | "amount" | "orderIndex"
  >[];
  currencies: Pick<
    Currency,
    "id" | "slug" | "title" | "symbol" | "minorUnitDigits"
  >[];
  operations: IWalletOperation[];
  nextCursor: string | null;
}
