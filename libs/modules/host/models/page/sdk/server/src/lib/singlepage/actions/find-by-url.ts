import {
  route,
  IResolvedPage,
  serverHost,
} from "@sps/host/models/page/sdk/model";
import {
  type IPageRedirect,
  HOST_SERVICE_REVALIDATION_SECRET,
  NextRequestOptions,
  PUBLIC_READ_CACHE_MAX_SIZE,
  PUBLIC_READ_CACHE_TTL_MS,
  consistencyRequestOptions,
  createMemoryCache,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

// Proxy and /api/revalidate are compiled separately in the same Host process.
interface IRedirectCache {
  entries: ReturnType<typeof createMemoryCache>;
  revision: number;
}

function redirects() {
  const host = globalThis as typeof globalThis & {
    spsPageRedirects?: IRedirectCache;
  };
  return (host.spsPageRedirects ??= {
    entries: createMemoryCache({
      ttlMs: PUBLIC_READ_CACHE_TTL_MS,
      maxSize: PUBLIC_READ_CACHE_MAX_SIZE,
    }),
    revision: 0,
  });
}

function redirectUrl(url: string) {
  const query = new URLSearchParams({ url, redirectOnly: "true" });
  return `${serverHost}${route}/find-by-url?${query}`;
}

async function redirectHeaders(url: string) {
  const options = await consistencyRequestOptions(redirectUrl(url), {
    next: {},
  });
  return new Headers(options.headers);
}

export async function invalidateRedirects({
  tags,
  path,
  type,
}: {
  tags: string[];
  path?: string;
  type?: "page" | "layout";
}) {
  const cache = redirects();
  // An older request finishing after this notification cannot restore its rule.
  cache.revision++;
  if (type === "layout") cache.entries.clear();
  for (const tag of tags) cache.entries.del(tag);
  if (path && type !== "layout") {
    const tag = (await redirectHeaders(path)).get("X-SPS-Query-Tag");
    if (tag) cache.entries.del(tag);
  }
}

/** Read only a public redirect. Never resolve a mask or forward visitor credentials. */
export async function redirectByUrl(
  url: string,
): Promise<IPageRedirect | undefined> {
  const cache = redirects();
  const headers =
    HOST_SERVICE_REVALIDATION_SECRET &&
    PUBLIC_READ_CACHE_TTL_MS > 0 &&
    url.length <= 2048
      ? await redirectHeaders(url)
      : undefined;
  const tag = headers?.get("X-SPS-Query-Tag");
  const saved = tag ? cache.entries.peek<IPageRedirect | null>(tag) : undefined;
  if (saved !== undefined) return saved ? { ...saved } : undefined;
  const revision = cache.revision;
  const res = await fetch(redirectUrl(url), {
    headers,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(1500),
  });
  const json = await responsePipe<{ data: IPageRedirect | null }>({ res });
  const redirect = json?.data;
  if (
    redirect !== null &&
    (!redirect ||
      (redirect.status !== 301 && redirect.status !== 308) ||
      typeof redirect.destination !== "string")
  )
    return;
  if (
    tag &&
    res.status === 200 &&
    !res.redirected &&
    !res.headers.has("Set-Cookie") &&
    res.headers.get("X-SPS-Public-Cache") === "1" &&
    res.headers.get("X-SPS-Consistency") &&
    cache.revision === revision
  ) {
    cache.entries.set(tag, redirect ? { ...redirect } : null);
  }
  return redirect ?? undefined;
}

interface Params {
  host?: string;
  url: string;
  catchErrors?: boolean;
  /** Treat only an actual HTTP 404 as an absent page; other failures still throw. */
  silentNotFound?: boolean;
  silentErrorStatuses?: number[];
  options?: Partial<NextRequestOptions>;
}

export async function action({
  host = serverHost,
  url,
  catchErrors = false,
  silentNotFound = false,
  silentErrorStatuses,
  options: requestOptions,
}: Params) {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const noCache = productionBuild;

  const cacheControlOptions: NextRequestOptions["headers"] = noCache
    ? { "Cache-Control": "no-store" }
    : {};

  const options: NextRequestOptions = {
    ...requestOptions,
    cache: requestOptions?.cache,
    headers: {
      ...cacheControlOptions,
      ...requestOptions?.headers,
    },
    next: {
      ...requestOptions?.next,
      tags: [...new Set([route, ...(requestOptions?.next?.tags || [])])],
    },
  };

  const stringifiedQuery = QueryString.stringify(
    {
      url,
    },
    {
      encodeValuesOnly: true,
    },
  );

  const requestUrl = `${host}${route}/find-by-url?${stringifiedQuery}`;
  const res = await fetch(
    requestUrl,
    await consistencyRequestOptions(requestUrl, options),
  );

  if (silentNotFound && res.status === 404) {
    return undefined;
  }

  const json = await responsePipe<{ data: IResolvedPage }>({
    res,
    catchErrors,
    silentErrorStatuses,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResolvedPage>(json);

  if (!transformedData?.id) {
    return;
  }

  return transformedData;
}
