import {
  route,
  IResolvedPage,
  serverHost,
} from "@sps/host/models/page/sdk/model";
import {
  type IPageRedirect,
  NextRequestOptions,
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

/** Read only a public redirect. Never resolve a mask or forward visitor credentials. */
export async function redirectByUrl(
  url: string,
): Promise<IPageRedirect | undefined> {
  const query = new URLSearchParams({ url, redirectOnly: "true" });
  const res = await fetch(`${serverHost}${route}/find-by-url?${query}`, {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(1500),
  });
  const json = await responsePipe<{ data: IPageRedirect | null }>({ res });
  const redirect = json?.data;
  if (
    redirect &&
    (redirect.status === 301 || redirect.status === 308) &&
    typeof redirect.destination === "string"
  ) {
    return redirect;
  }
  return undefined;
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
