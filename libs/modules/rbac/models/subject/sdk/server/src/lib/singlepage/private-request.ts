import { serverHost } from "@sps/rbac/models/subject/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IRequest {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export async function privateRequest<T>(
  path: string,
  { host = serverHost, options }: IRequest,
  method: "GET" | "POST" | "PATCH" = "GET",
  data?: unknown,
): Promise<T> {
  const headers = new Headers(options?.headers);
  let body: FormData | string | undefined;
  if (data instanceof FormData) {
    headers.delete("Content-Type");
    body = data;
  } else if (data !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify({ data });
  }
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    headers,
    method,
    body,
    redirect: "error",
    cache: "no-store",
    next: { ...options?.next, revalidate: 0 },
  });
  const result = await responsePipe<{ data: T }>({ res });
  if (result?.data == null) throw new Error("Missing private Subject response");
  return result.data;
}
