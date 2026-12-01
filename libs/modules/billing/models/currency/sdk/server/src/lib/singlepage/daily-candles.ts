import type {
  IDailyCandle,
  IDailyCandleQuery,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { route, serverHost } from "@sps/billing/models/currency/sdk/model";
import {
  consistencyRequestOptions,
  type NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IDailyCandlesProps {
  id: string;
  params: Omit<IDailyCandleQuery, "baseCurrencyId">;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export async function dailyCandles({
  id,
  params,
  host = serverHost,
  options,
}: IDailyCandlesProps): Promise<IDailyCandle[]> {
  const query = QueryString.stringify(params, { encodeValuesOnly: true });
  const url = `${host}${route}/${encodeURIComponent(id)}/rates/candles?${query}`;
  const request = await consistencyRequestOptions(url, {
    credentials: "include",
    ...options,
    method: "GET",
    cache: "no-store",
    next: { revalidate: 0 },
  });
  const res = await fetch(url, request);
  const json = await responsePipe<{ data: IDailyCandle[] }>({
    res,
  });
  return transformResponseItem(json);
}
