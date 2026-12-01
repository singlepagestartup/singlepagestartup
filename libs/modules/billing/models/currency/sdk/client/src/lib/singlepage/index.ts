"use client";

import {
  IModel,
  route,
  clientHost,
  query,
  options,
} from "@sps/billing/models/currency/sdk/model";
import { factory, queryClient } from "@sps/shared-frontend-client-api";
export { Provider, queryClient } from "@sps/shared-frontend-client-api";

import { useRateHistory, type IRateHistoryProps } from "./rate-history";
import type { ICurrencyRateHistoryEntry } from "@sps/billing/models/currency/sdk/model/src/lib/rates";

import type { IDailyCandle } from "@sps/billing/models/currency/sdk/model";
import { useDailyCandles, type IDailyCandlesProps } from "./daily-candles";

export interface IProps {
  IDailyCandlesProps: IDailyCandlesProps;
  IRateHistoryProps: IRateHistoryProps;
}

export interface IResult {
  IDailyCandlesResult: IDailyCandle[];
  IRateHistoryResult: ICurrencyRateHistoryEntry[];
}

export const api = {
  ...factory<IModel>({
    queryClient,
    route,
    host: clientHost,
    params: query,
    options,
  }),
  dailyCandles: useDailyCandles,
  rateHistory: useRateHistory,
};
