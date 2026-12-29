import { serverHost } from "@sps/rbac/models/subject/sdk/model";
import type { IArticlePrivateFiles } from "@sps/rbac/models/subject/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IScope {
  articleId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export async function request(
  { host = serverHost, options }: IScope,
  path: string,
  method: "GET" | "POST" | "DELETE",
  body?: FormData,
): Promise<IArticlePrivateFiles> {
  const headers = new Headers(options?.headers);
  headers.delete("Content-Type");
  const requestOptions: NextRequestOptions = {
    credentials: "include",
    ...options,
    headers,
    method,
    cache: "no-store",
    redirect: "error",
    body,
    next: { ...options?.next, revalidate: 0 },
  };
  const res = await fetch(`${host}${path}`, requestOptions);
  const result = await responsePipe<{ data: IArticlePrivateFiles }>({ res });
  if (!result?.data) throw new Error("Missing Article file access response");
  return result.data;
}
