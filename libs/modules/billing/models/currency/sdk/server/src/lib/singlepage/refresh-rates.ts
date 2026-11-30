import type { ICurrencyRateRefreshResult } from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { route, serverHost } from "@sps/billing/models/currency/sdk/model";
import {
  type NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";

export interface IRefreshRatesProps {
  id: string;
  options: Pick<NextRequestOptions, "headers" | "signal">;
}

export async function refreshRates({
  id,
  options,
}: IRefreshRatesProps): Promise<ICurrencyRateRefreshResult> {
  const res = await fetch(
    `${serverHost}${route}/${encodeURIComponent(id)}/rates/refresh`,
    {
      headers: options.headers,
      signal: options.signal,
      method: "POST",
      cache: "no-store",
      redirect: "error",
    },
  );
  const json = await responsePipe<{ data: ICurrencyRateRefreshResult }>({
    res,
  });
  return transformResponseItem(json);
}
