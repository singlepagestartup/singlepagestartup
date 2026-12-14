"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  articleAccessTopics,
  clientHost,
} from "@sps/rbac/models/subject/sdk/model";
import {
  consistencyQueryKey,
  queryClient,
  subscription,
} from "@sps/shared-frontend-client-api";

export function usePrivateWidgetRead<T>(
  path: string,
  read: (signal: AbortSignal) => Promise<T>,
  params?: unknown,
) {
  useEffect(() => subscription(path, queryClient), [path]);
  return useQuery<T>(
    {
      queryKey: consistencyQueryKey(path, params, clientHost),
      gcTime: 0,
      retry: false,
      refetchOnMount: "always",
      refetchOnWindowFocus: "always",
      meta: {
        topics: articleAccessTopics,
      },
      queryFn: ({ signal }) => read(signal),
    },
    queryClient,
  );
}
