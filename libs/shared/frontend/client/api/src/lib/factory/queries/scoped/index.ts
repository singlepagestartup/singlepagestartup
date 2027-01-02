"use client";

import { useEffect } from "react";
import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import { type factory, subscription } from "../..";
import { queryClient, useQueryScope } from "../../../provider";
import { scopedQueryOptions } from "../../../provider/query-scope";
import { deriveTopicsFromPath, UUID_VALUE_REGEX } from "@sps/shared-utils";

export interface IScopedRead {
  principalId: string;
  topics: readonly string[];
  variant?: string;
}

type TDetailApi<T> = Pick<
  ReturnType<typeof factory<T>>,
  "route" | "findByIdQuery"
>;

interface IRecord {
  id: string;
  variant?: string | null;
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

export function scopedReadStatus(queries: TQuery[]) {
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
  { principalId, topics }: IScopedRead,
  api: TDetailApi<T>,
  id: string,
  scope: string | null,
) {
  const { queryKey, queryFn } = api.findByIdQuery({
    id,
    principalId,
    silent: true,
    options: { cache: "no-store" },
  });
  return {
    queryKey,
    ...scopedQueryOptions(scope, queryKey, {
      topics: [...new Set([...topics, ...deriveTopicsFromPath(api.route)])],
    }),
    enabled: Boolean(scope),
    retry: false,
    refetchOnWindowFocus: "always" as const,
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<T | null> => {
      try {
        const row = await queryFn({ signal });
        return row?.id === id ? row : null;
      } catch (error) {
        if (denied(error)) return null;
        throw error;
      }
    },
  };
}

export function useScopedRecords<T extends IRecord>(
  context: IScopedRead,
  api: TDetailApi<T>,
  requested: string[],
) {
  const scope = useQueryScope();
  const ids = [...new Set(requested.filter((id) => UUID_VALUE_REGEX.test(id)))];
  const queries = useQueries(
    {
      queries: ids.map((id) => detailQuery<T>(context, api, id, scope)),
    },
    queryClient,
  );
  const { route } = api;
  useEffect(() => subscription(route, queryClient), [route]);
  const records = new Map<string, T>();
  for (const { data } of queries) {
    if (
      scope &&
      data &&
      (context.variant === undefined || data.variant === context.variant)
    )
      records.set(data.id, data);
  }
  const deniedIds = ids.filter(
    (_, index) =>
      queries[index]?.data === null || denied(queries[index]?.error),
  );
  return { records, queries, deniedIds };
}

/** A collection supplies candidate IDs. Only the exact GET establishes each association. */
export function useScopedLinks<T extends ILink>(
  context: IScopedRead,
  api: TDetailApi<T> & Pick<ReturnType<typeof factory<T>>, "find">,
  parent: Extract<keyof T, string>,
  parentIds: string[],
  renderedIds: string[] = [],
) {
  const scope = useQueryScope();
  const ids = [...new Set(parentIds.filter(Boolean))];
  const enabled = Boolean(scope && ids.length);
  const filters = [
    ids.length === 1
      ? { column: parent, method: "eq", value: ids[0] }
      : { column: parent, method: "inArray", value: ids },
    ...(context.variant === undefined
      ? []
      : [{ column: "variant", method: "eq", value: context.variant }]),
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
          ...new Set([...context.topics, ...deriveTopicsFromPath(api.route)]),
        ],
        reconcileOnListPatch: true,
      },
      select: (records: IRecord[]) => records.map(({ id }) => ({ id })),
    },
  });
  const candidates = enabled && !denied(list.error) ? (list.data ?? []) : [];
  const { records, queries, deniedIds } = useScopedRecords<T>(
    context,
    api,
    candidates.map(({ id }) => id).filter((id) => !renderedIds.includes(id)),
  );
  const parents = new Set(ids);
  const links = [...records.values()].filter((row) =>
    parents.has(String(row[parent])),
  );
  links.sort((a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id));
  const active: TQuery[] = enabled ? [list, ...queries] : [];
  // The metadata query returns IDs in placement order, without the denied records' fields.
  return {
    links,
    queries: active,
    deniedIds,
    orderedIds: candidates.map(({ id }) => id),
  };
}
