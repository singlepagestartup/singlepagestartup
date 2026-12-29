import { serverHost } from "@sps/rbac/models/subject/sdk/model";
import {
  responsePipe,
  readChatAttachmentBlob,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

export interface IRequest {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
  params?: object;
}
export async function request<T>(
  path: string,
  props: IRequest,
  method: "GET" | "PATCH" | "POST" | "DELETE",
  data?: object,
): Promise<T> {
  const res = await fetch(
    url(path, props),
    requestOptions(props, data, method),
  );
  const json = await responsePipe<{ data: T }>({ res });
  return transformResponseItem<T>(json);
}

function url(path: string, props: IRequest) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(props.params ?? {})) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

  const queryString = query.toString();

  return (
    (props.host ?? serverHost) + path + (queryString ? "?" + queryString : "")
  );
}

function requestOptions(
  props: IRequest,
  data?: object,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
): NextRequestOptions {
  const headers = new Headers(props.options?.headers);
  headers.set("Cache-Control", "no-store");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...props.options,
    headers,
    cache: "no-store",
    method,
    next: { revalidate: 0 },
  };

  if (data) {
    if (data instanceof FormData) {
      headers.delete("Content-Type");
      requestOptions.body = data;
    } else {
      headers.set("Content-Type", "application/json");
      requestOptions.body = JSON.stringify({ data });
    }
  } else {
    delete requestOptions.body;
    if (method === "GET") headers.set("X-SPS-Consistency", "1");
  }

  return requestOptions;
}

export async function requestFile(
  path: string,
  props: IRequest & { maxBytes?: number },
) {
  const res = await fetch(url(path, props), requestOptions(props));
  if (!res.ok) {
    await responsePipe({ res });
    throw new Error("Conversation file is unavailable");
  }
  return readChatAttachmentBlob(res, props.maxBytes);
}
