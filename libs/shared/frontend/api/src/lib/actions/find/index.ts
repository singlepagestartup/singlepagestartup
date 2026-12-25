import {
  NextRequestOptions,
  REACT_QUERY_MAX_CONCURRENT_QUERIES,
  UUID_VALUE_REGEX,
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import type { ReadRequest } from "../find-by-id";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { action as findById } from "../find-by-id";

export interface IProps {
  route: string;
  host: string;
  /** The caller owns detail queries, including per-record access denials. */
  metadataOnly?: boolean;
  /** Reports a successful array read. Hydrated lists include the source IDs before access filtering. */
  onCollectionRead?: (ids?: readonly string[]) => void;
  catchErrors?: boolean;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult<T> = T[] | undefined;

/** A predicate or sort on detail data makes even a guest list depend on grants. */
export function privateCollectionQuery({ route, params }: IProps) {
  if (params?.deleted === "only") {
    return true;
  }
  const publicFields = ["id", "createdAt", "updatedAt", "slug"];
  if (route.includes("-to-")) publicFields.push("orderIndex");
  return [params?.filters?.and, params?.filters?.or, params?.orderBy?.and].some(
    (items) =>
      items !== undefined &&
      (!Array.isArray(items) ||
        items.some((item) => !publicFields.includes(item?.column))),
  );
}

async function loadRecords<T>(
  props: IProps,
  rows: unknown[],
  read?: ReadRequest,
) {
  const ids = rows.map((row) => {
    if (
      !row ||
      typeof row !== "object" ||
      !("id" in row) ||
      typeof row.id !== "string" ||
      !UUID_VALUE_REGEX.test(row.id)
    ) {
      throw new Error("Invalid collection record ID");
    }
    return row.id;
  });
  const records = new Map<string, T>();
  const unique = [...new Set(ids)];
  const limit = Math.max(1, REACT_QUERY_MAX_CONCURRENT_QUERIES);

  // Keep the list's principal, but never send its filters or pagination to an item.
  for (let offset = 0; offset < unique.length; offset += limit) {
    await Promise.all(
      unique.slice(offset, offset + limit).map(async (id) => {
        try {
          const record = await findById<T>(
            {
              id,
              host: props.host,
              route: props.route,
              options: props.options,
              ...(props.params?.deleted === "only"
                ? { params: { deleted: "only" } }
                : {}),
              revalidate: props.revalidate,
            },
            read,
          );
          if (
            !record ||
            typeof record !== "object" ||
            !("id" in record) ||
            record.id !== id
          ) {
            throw new Error("Unexpected detail record ID");
          }
          records.set(id, record);
        } catch (error) {
          if (
            error &&
            typeof error === "object" &&
            "status" in error &&
            [401, 403, 404].includes(Number(error.status))
          ) {
            return;
          }
          throw error;
        }
      }),
    );
  }
  const data = ids.flatMap((id) => {
    const record = records.get(id);
    return record === undefined ? [] : [record];
  });
  props.onCollectionRead?.(ids);
  return data;
}

export async function readCollection(
  { host, route, params, options, revalidate }: IProps,
  suffix: "" | "/count",
  noCache: boolean,
  read?: ReadRequest,
) {
  const { deleted, ...query } = params ?? {};
  const path = route + (deleted === "only" ? "/trash" : "") + suffix;
  const url = `${host}${path}?${QueryString.stringify(query, { encodeValuesOnly: true })}`;
  const headers = new Headers(options?.headers);
  if (noCache || params?.deleted === "only") {
    headers.set("Cache-Control", "no-store");
  }

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    ...(noCache || params?.deleted === "only" ? { cache: "no-store" } : {}),
    headers,
    next: {
      tags: read ? [] : [path],
      ...options?.next,
      ...(revalidate !== undefined ? { revalidate: revalidate } : {}),
    },
    signal: options?.signal ?? AbortSignal.timeout(600000),
  };

  const res = await (read ?? fetch)(
    url,
    await consistencyRequestOptions(url, requestOptions),
  );
  return { res, signal: requestOptions.signal };
}

export async function action<T>(
  props: IProps,
  read?: ReadRequest,
): Promise<IResult<T>> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const noCache =
    productionBuild ||
    (!read && (props.metadataOnly === true || privateCollectionQuery(props)));
  const { res, signal } = await readCollection(props, "", noCache, read);
  const json = await responsePipe<{ data: IResult<T>; metadataOnly?: boolean }>(
    {
      res,
      catchErrors: props.catchErrors || productionBuild,
    },
  );

  if (!json) {
    return;
  }

  const data = transformResponseItem<IResult<T>>(json);
  if (json.metadataOnly !== true && props.metadataOnly) {
    throw new Error("Missing collection metadata marker");
  }
  if (json.metadataOnly !== true || props.metadataOnly || !data?.length) {
    if (Array.isArray(data)) {
      props.onCollectionRead?.();
    }
    return data;
  }
  // A filter can make the list private. Each detail has its own authorization
  // and cache policy, so only forward headers supplied by the caller.
  return loadRecords<T>(
    { ...props, options: { ...props.options, signal } },
    data,
    read,
  );
}
