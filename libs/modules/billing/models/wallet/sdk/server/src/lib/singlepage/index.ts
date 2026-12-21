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
  findByIdPopulate: factory<IModelPopulate>({
    host: serverHost,
    route: populateRoute,
    options: { cache: "no-store" },
  }).findById,
  findByIdStatement: factory<IWalletStatement>({
    host: serverHost,
    route: statementRoute,
    options: { cache: "no-store" },
  }).findById,
};
