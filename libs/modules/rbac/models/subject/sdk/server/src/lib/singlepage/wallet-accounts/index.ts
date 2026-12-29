import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

export interface IAccountRequest {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export async function request<T>(
  props: IAccountRequest,
  method: "GET" | "POST" | "PATCH",
  path: string,
  fields: Record<string, unknown> = {},
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  const url = new URL(
    `${route}/${encodeURIComponent(props.id)}${path}`,
    props.host ?? serverHost,
  );
  headers.set("Cache-Control", "no-store");
  if (method === "GET") {
    headers.set("X-SPS-Consistency", "1");
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  } else {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    ...props.options,
    credentials: "include",
    cache: "no-store",
    next: { revalidate: 0 },
    method,
    headers,
    body: method === "GET" ? undefined : JSON.stringify(fields),
  });
  const payload = await responsePipe<{ data: T }>({ res });
  if (!payload) throw new Error("Missing wallet response");
  return payload.data;
}
