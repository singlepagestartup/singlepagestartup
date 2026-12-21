import { factory } from "@sps/shared-frontend-server-api";
import {
  type IModel,
  type ITransactionDetails,
  receiptRoute,
  route,
  serverHost,
  query,
} from "@sps/billing/models/transaction/sdk/model";

export type IProps = {};

export type IResult = {};

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  findByIdReceipt: factory<ITransactionDetails>({
    host: serverHost,
    route: receiptRoute,
    options: { cache: "no-store" },
  }).findById,
};
