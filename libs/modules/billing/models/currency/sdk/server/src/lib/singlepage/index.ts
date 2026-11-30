import type {
  ICurrencyRateHistoryEntry,
  ICurrencyRateRefreshResult,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { factory } from "@sps/shared-frontend-server-api";
import {
  serverHost,
  route,
  IModel,
  query,
  options,
} from "@sps/billing/models/currency/sdk/model";

import { rateHistory, type IRateHistoryProps } from "./rate-history";
import { refreshRates, type IRefreshRatesProps } from "./refresh-rates";

export interface IProps {
  IRateHistoryProps: IRateHistoryProps;
  IRefreshRatesProps: IRefreshRatesProps;
}

export interface IResult {
  IRateHistoryResult: ICurrencyRateHistoryEntry[];
  IRefreshRatesResult: ICurrencyRateRefreshResult;
}

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    options,
    params: query,
  }),
  rateHistory,
  refreshRates,
};
