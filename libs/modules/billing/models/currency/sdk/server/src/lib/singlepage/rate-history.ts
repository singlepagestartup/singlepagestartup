import type {
  ICurrencyRateHistoryEntry,
  ICurrencyRateHistoryQuery,
} from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { route, serverHost } from "@sps/billing/models/currency/sdk/model";
import {
  consistencyRequestOptions,
  type NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IRateHistoryProps {
  id: string;
  params: ICurrencyRateHistoryQuery;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export async function rateHistory({
  id,
  params,
  host = serverHost,
  options,
}: IRateHistoryProps): Promise<ICurrencyRateHistoryEntry[]> {
  const query = QueryString.stringify(params, { encodeValuesOnly: true });
  const url = `${host}${route}/${encodeURIComponent(id)}/rates?${query}`;
  const request = await consistencyRequestOptions(url, {
    credentials: "include",
    ...options,
    method: "GET",
    cache: "no-store",
    next: { revalidate: 0 },
  });
  const res = await fetch(url, request);
  const json = await responsePipe<{ data: ICurrencyRateHistoryEntry[] }>({
    res,
  });
  return transformResponseItem(json);
}
