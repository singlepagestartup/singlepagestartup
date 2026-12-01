import {
  configuredSubjectApiHost,
  route,
} from "@sps/rbac/models/subject/sdk/model";
import {
  type NextRequestOptions,
  UUID_VALUE_REGEX,
  responsePipe,
  transformResponseItem,
} from "@sps/shared-utils";
import QueryString from "qs";

export interface IOrderAggregateRequest {
  id: string;
  host?: string;
  tag?: string;
  revalidate?: number;
  params?: {
    [key: string]: any;
  };
  options?: Partial<NextRequestOptions>;
}

export async function readOrderAggregate<T>(
  operation: "quantity" | "total",
  { id, host, params, options }: IOrderAggregateRequest,
): Promise<T> {
  if (!UUID_VALUE_REGEX.test(id)) {
    throw new Error("Validation error. Expected a subject UUID");
  }
  const url = new URL(configuredSubjectApiHost(host) + route);
  url.pathname += `/${encodeURIComponent(id)}/ecommerce-module/orders/${operation}`;
  url.search = QueryString.stringify(params);

  const headers = new Headers(options?.headers);
  headers.set("Cache-Control", "no-store");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    method: "GET",
    redirect: "error",
    cache: "no-store",
    headers,
    next: { ...options?.next, revalidate: 0 },
  };
  const res = await fetch(url.href, requestOptions);
  return transformResponseItem(await responsePipe<{ data: T }>({ res }));
}
