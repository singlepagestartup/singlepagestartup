"use client";

import type { IDailyCandle } from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { useEffect } from "react";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { clientHost, route } from "@sps/billing/models/currency/sdk/model";
import {
  dailyCandles as fetchDailyCandles,
  type IDailyCandlesProps as IServerDailyCandlesProps,
} from "@sps/billing/models/currency/sdk/server/src/lib/singlepage/daily-candles";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IDailyCandlesProps extends IServerDailyCandlesProps {
  reactQueryOptions?: Partial<UseQueryOptions<IDailyCandle[]>>;
}

export function useDailyCandles({
  id,
  host = clientHost,
  params,
  options,
  reactQueryOptions,
}: IDailyCandlesProps) {
  const path = `${route}/${encodeURIComponent(id)}/rates/candles`;
  useEffect(() => subscription(path, queryClient), [path]);
  const { meta, ...queryOptions } = reactQueryOptions ?? {};
  return useQuery<IDailyCandle[]>({
    ...queryOptions,
    queryKey: consistencyQueryKey(path, params, host),
    meta: {
      ...meta,
      topics: [
        "billing.currencies-to-currencies",
        ...(Array.isArray(meta?.topics) ? meta.topics : []),
      ],
    },
    queryFn: ({ signal }) =>
      fetchDailyCandles({
        id,
        host,
        params,
        options: {
          ...options,
          signal,
          headers: saturateHeaders(
            Object.fromEntries(new Headers(options?.headers)),
          ),
        },
      }),
  });
}
