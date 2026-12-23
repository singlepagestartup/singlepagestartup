import {
  route,
  clientHost,
  diagnosticSearchParams,
  serverHost,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type IDiagnosticDetail,
  type IDiagnosticPage,
  type IDiagnosticQuery,
  type IDiagnosticSummary,
  type IDiagnosticWindow,
  type NextRequestOptions,
  responsePipe,
  UUID_VALUE_REGEX,
} from "@sps/shared-utils";

export interface IOptions {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

async function request<T extends IDiagnosticWindow>(
  path: string,
  { host = serverHost, options }: IOptions,
) {
  const requestedBase = host.replace(/\/$/, "");
  const apiBase = [serverHost, clientHost]
    .map((base) => base.replace(/\/$/, ""))
    .find((base) => base === requestedBase);
  if (!apiBase) {
    throw new Error("Validation error. Expected a configured API host");
  }
  // Forward only the caller’s bearer token. The gateway checks each route grant.
  const authorization = new Headers(options?.headers).get("Authorization");
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (authorization) {
    headers.set("Authorization", authorization);
  }
  const requestOptions: NextRequestOptions = {
    ...options,
    headers,
    method: "GET",
    body: undefined,
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    next: { revalidate: 0 },
  };
  const res = await fetch(
    `${apiBase}${route}/diagnostics/${path}`,
    requestOptions,
  );
  const json = await responsePipe<{ data: T }>({ res });
  if (
    !json?.data ||
    !Number.isFinite(Date.parse(json.data.serverTime)) ||
    (json.data.expiresAt !== undefined &&
      !Number.isFinite(Date.parse(json.data.expiresAt)))
  ) {
    throw new Error("Invalid diagnostics response");
  }
  return json.data;
}

export function diagnosticEvents(
  query: IDiagnosticQuery,
  options: IOptions = {},
) {
  return request<IDiagnosticPage>(
    `events?${diagnosticSearchParams(query)}`,
    options,
  );
}

export function diagnosticSummary(
  query: IDiagnosticQuery,
  options: IOptions = {},
) {
  return request<IDiagnosticSummary>(
    `summary?${diagnosticSearchParams(query)}`,
    options,
  );
}

export async function diagnosticEvent(eventId: string, options: IOptions = {}) {
  if (!UUID_VALUE_REGEX.test(eventId)) {
    throw Object.assign(
      new Error("Validation error. Invalid diagnostic event ID"),
      {
        status: 400,
      },
    );
  }
  return request<IDiagnosticDetail>(
    `events/${encodeURIComponent(eventId)}`,
    options,
  );
}
