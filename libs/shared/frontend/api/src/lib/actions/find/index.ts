import {
  NextRequestOptions,
  REACT_QUERY_MAX_CONCURRENT_QUERIES,
  UUID_VALUE_REGEX,
  consistencyRequestOptions,
  isContentCollection,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { action as findById } from "../find-by-id";

export interface IProps {
  route: string;
  host: string;
  /** The caller owns detail queries, including per-record access denials. */
  metadataOnly?: boolean;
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
  if (!isContentCollection(route)) {
    return false;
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

async function loadRecords<T>(props: IProps, rows: unknown[]) {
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
  const options = {
    ...props.options,
    cache: "no-store" as const,
  };
  // Keep the list's principal, but never send its filters or pagination to an item.
  for (let offset = 0; offset < unique.length; offset += limit) {
    await Promise.all(
      unique.slice(offset, offset + limit).map(async (id) => {
        try {
          const record = await findById<T>({
            id,
            host: props.host,
            route: props.route,
            options,
          });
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
  return ids.flatMap((id) => {
    const record = records.get(id);
    return record === undefined ? [] : [record];
  });
}

export async function action<T>(props: IProps): Promise<IResult<T>> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const { params, route, options, host } = props;

  const stringifiedQuery = QueryString.stringify(params, {
    encodeValuesOnly: true,
  });

  const noCache =
    productionBuild || props.metadataOnly || privateCollectionQuery(props);
  const headers = new Headers(options?.headers);
  if (noCache) headers.set("Cache-Control", "no-store");

  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    ...(noCache ? { cache: "no-store" } : {}),
    headers,
    next: {
      tags: [route],
      ...options?.next,
    },
    signal: options?.signal ?? AbortSignal.timeout(600000),
  };

  const res = await fetch(
    `${host}${route}?${stringifiedQuery}`,
    await consistencyRequestOptions(
      `${host}${route}?${stringifiedQuery}`,
      requestOptions,
    ),
  );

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
  if (json.metadataOnly !== true && isContentCollection(route)) {
    throw new Error("Missing collection metadata marker");
  }
  if (json.metadataOnly !== true || props.metadataOnly || !data?.length) {
    return data;
  }
  return loadRecords<T>({ ...props, options: requestOptions }, data);
}
