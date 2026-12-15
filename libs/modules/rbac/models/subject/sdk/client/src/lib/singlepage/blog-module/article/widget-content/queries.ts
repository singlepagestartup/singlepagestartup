"use client";

import { useEffect } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import { articleAccessTopics } from "@sps/rbac/models/subject/sdk/model";
import { actions } from "@sps/shared-frontend-api";
import {
  consistencyPrincipal,
  consistencyQueryKey,
  type factory,
  queryClient,
  requestLimiter,
  subscription,
  useQueryScope,
} from "@sps/shared-frontend-client-api";
import { saturateHeaders } from "@sps/shared-frontend-client-utils";
import { deriveTopicsFromPath, UUID_VALUE_REGEX } from "@sps/shared-utils";

interface IEndpoint {
  route: string;
  clientHost: string;
}

interface IRecord {
  id: string;
}

interface ILink extends IRecord {
  orderIndex: number;
}

type TQuery = Pick<
  UseQueryResult<unknown>,
  "isPending" | "isError" | "error" | "data" | "refetch"
>;

function denied(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  );
}

export function readStatus(queries: TQuery[]) {
  const failed = queries.filter(
    (query) => query.isError && !denied(query.error),
  );
  return {
    denied: queries.some((query) => query.data === null || denied(query.error)),
    loading: queries.some((query) => query.isPending),
    error: failed.length > 0,
    async retry() {
      await Promise.all(failed.map((query) => query.refetch()));
    },
  };
}

function detailQuery<T extends IRecord>(
  { route, clientHost: host }: IEndpoint,
  id: string,
  subjectId: string,
  scope: string | null,
) {
  const key = consistencyQueryKey(`${route}/${id}`, undefined, host);
  return {
    queryKey: [...key, { protectedContentScope: scope }],
    enabled: Boolean(scope),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: "always" as const,
    meta: {
      topics: [
        ...new Set([...articleAccessTopics, ...deriveTopicsFromPath(route)]),
      ],
      protectedContentScope: scope,
    },
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<T | null> => {
      try {
        return await requestLimiter.run(async () => {
          signal.throwIfAborted();
          const headers = saturateHeaders();
          const bearer = new Headers(headers).get("Authorization");
          const principal = consistencyPrincipal(bearer?.slice(7) ?? "");
          if (principal !== subjectId && !principal.startsWith(`${subjectId}:`))
            return null;
          const row = await actions.findById<T>({
            id,
            route,
            host,
            options: { cache: "no-store", headers, signal },
          });
          return row?.id === id ? row : null;
        });
      } catch (error) {
        if (denied(error)) return null;
        throw error;
      }
    },
  };
}

export function useRecords<T extends IRecord>(
  subjectId: string,
  endpoint: IEndpoint,
  requested: string[],
) {
  const scope = useQueryScope();
  const ids = [...new Set(requested.filter((id) => UUID_VALUE_REGEX.test(id)))];
  const queries = useQueries(
    {
      queries: ids.map((id) => detailQuery<T>(endpoint, id, subjectId, scope)),
    },
    queryClient,
  );
  const { route } = endpoint;
  useEffect(() => subscription(route, queryClient), [route]);
  const records = new Map<string, T>();
  for (const { data } of queries) {
    if (data) records.set(data.id, data);
  }
  return { records, queries };
}

/** A collection supplies candidate IDs. Only the exact GET establishes each association. */
export function useLinks<T extends ILink>(
  subjectId: string,
  endpoint: IEndpoint,
  api: Pick<ReturnType<typeof factory<T>>, "find">,
  parent: Extract<keyof T, string>,
  parentIds: string[],
) {
  const scope = useQueryScope();
  const ids = [...new Set(parentIds.filter(Boolean))];
  const enabled = Boolean(scope && ids.length);
  const filters = [
    ids.length === 1
      ? { column: parent, method: "eq", value: ids[0] }
      : { column: parent, method: "inArray", value: ids },
  ];
  const list = api.find({
    metadataOnly: true,
    params: {
      // qs parses indexed arrays over 20 entries as objects. The API also accepts JSON filter groups.
      filters: { and: ids.length > 20 ? JSON.stringify(filters) : filters },
      orderBy: {
        and: [
          { column: "orderIndex", method: "asc" },
          { column: "id", method: "asc" },
        ],
      },
    },
    options: { cache: "no-store" },
    reactQueryOptions: {
      enabled,
      retry: false,
      refetchOnWindowFocus: "always",
      meta: {
        topics: [
          ...new Set([
            ...articleAccessTopics,
            ...deriveTopicsFromPath(endpoint.route),
          ]),
        ],
        reconcileOnListPatch: true,
      },
      select: (records: IRecord[]) => records.map(({ id }) => ({ id })),
    },
  });
  const candidates = enabled && !denied(list.error) ? (list.data ?? []) : [];
  const { records, queries } = useRecords<T>(
    subjectId,
    endpoint,
    candidates.map(({ id }) => id),
  );
  const parents = new Set(ids);
  const links = [...records.values()].filter((row) =>
    parents.has(String(row[parent])),
  );
  links.sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  const active: TQuery[] = enabled ? [list, ...queries] : [];
  return { links, queries: active };
}
