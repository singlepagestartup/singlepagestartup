import { factory } from "@sps/shared-frontend-server-api";
import {
  populateRoute,
  serverHost,
  type IModel,
  type IModelPopulate,
  type IWalletStatement,
  statementRoute,
  route,
  query,
} from "@sps/billing/models/wallet/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  /** @summary Read one wallet with its currencies, linked transactions and a cursor for older entries. */
  findByIdPopulate: factory<IModelPopulate>({
    host: serverHost,
    route: populateRoute,
    options: { cache: "no-store" },
  }).findById,
  /** @summary Read a wallet statement with balances by currency and a page of operations. */
  findByIdStatement: factory<IWalletStatement>({
    host: serverHost,
    route: statementRoute,
    options: { cache: "no-store" },
  }).findById,
};
