"use client";

import type { ICurrencyRateHistoryEntry } from "@sps/billing/models/currency/sdk/model/src/lib/rates";
import { useEffect } from "react";
import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
import { clientHost, route } from "@sps/billing/models/currency/sdk/model";
import {
  rateHistory as fetchRateHistory,
  type IRateHistoryProps as IServerRateHistoryProps,
} from "@sps/billing/models/currency/sdk/server/src/lib/singlepage/rate-history";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";

export interface IRateHistoryProps extends IServerRateHistoryProps {
  reactQueryOptions?: Partial<UseQueryOptions<ICurrencyRateHistoryEntry[]>>;
}

export function useRateHistory({
  id,
  host = clientHost,
  params,
  options,
  reactQueryOptions,
}: IRateHistoryProps) {
  const path = `${route}/${encodeURIComponent(id)}/rates`;
  useEffect(() => subscription(path, queryClient), [path]);
  const { meta, ...queryOptions } = reactQueryOptions ?? {};
  return useQuery<ICurrencyRateHistoryEntry[]>({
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
      fetchRateHistory({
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
