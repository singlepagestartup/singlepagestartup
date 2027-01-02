import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  type IModelPopulate,
  populateRoute,
  type ITransactionReceipt,
  receiptRoute,
  route,
  serverHost,
  query,
} from "@sps/billing/models/transaction/sdk/model";

export type IProps = {};

export type IResult = {};

const populate = factory<IModelPopulate>({
  host: serverHost,
  route: populateRoute,
  options: { cache: "no-store" },
});

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  /** @summary List transactions with wallet links, currencies and related transactions in the same response. */
  findPopulate: populate.find,
  /** @summary Read one transaction with its wallet links, currencies and related transactions. */
  findByIdPopulate: populate.findById,
  /** @summary Read a payment receipt with the transaction's amount, denomination and wallet roles. */
  findByIdReceipt: factory<ITransactionReceipt>({
    host: serverHost,
    route: receiptRoute,
    options: { cache: "no-store" },
  }).findById,
};
