import {
  clientHost,
  serverHost,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import {
  NextRequestOptions,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export interface IProps {
  /** The API host can dispatch to its mounted RBAC controller in this request. */
  request?: (url: URL, init: RequestInit) => Promise<Response>;
  host?: string;
  catchErrors?: boolean;
  tag?: string;
  revalidate?: number;
  params: {
    permission: {
      route: string;
      method: string;
      type?: "HTTP";
    };
  };
  options?: Partial<NextRequestOptions>;
}

export type IResult = { ok: true; public: boolean } | undefined;

export async function action(props: IProps): Promise<IResult> {
  const productionBuild = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;

  const { params, options, host = serverHost } = props;

  const requestedBase = host.replace(/\/$/, "");
  const apiBase = [serverHost, clientHost]
    .map((base) => base.replace(/\/$/, ""))
    .find((base) => base === requestedBase);
  if (!apiBase) {
    throw new Error("Validation error. Expected a configured API host");
  }

  const url = new URL(apiBase + route + "/authentication/is-authorized");
  for (const [key, value] of Object.entries(params?.permission ?? {})) {
    if (value !== undefined) url.searchParams.set(`permission[${key}]`, value);
  }

  const headers = new Headers(options?.headers);
  if (productionBuild && !headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    method: "GET",
    redirect: "error",
    headers,
    next: {
      tags: [route],
      ...options?.next,
    },
  };

  const res = props.request
    ? await props.request(url, requestOptions)
    : await fetch(url, requestOptions);

  const json = await responsePipe<{ data: IResult }>({
    res,
    catchErrors: props.catchErrors || productionBuild,
  });

  if (!json) {
    return;
  }

  const transformedData = transformResponseItem<IResult>(json);

  return transformedData;
}
