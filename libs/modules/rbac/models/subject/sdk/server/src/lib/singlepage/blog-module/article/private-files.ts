import { serverHost } from "@sps/rbac/models/subject/sdk/model";
import {
  articlePrivateFilesPath,
  articlePrivateFilePlacementsPath,
  type IArticlePrivateFiles,
  type IArticlePrivateFileChange,
  type IArticlePrivateFilePlacements,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-article-private-files";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IProps {
  articleId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export interface IChangeProps extends IProps {
  data: IArticlePrivateFileChange;
}

async function request<T>(
  { host = serverHost, options }: IProps,
  path: string,
  body?: FormData,
): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.delete("Content-Type");
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    headers,
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    body,
    next: { ...options?.next, revalidate: 0 },
  });
  const result = await responsePipe<{ data: T }>({ res });
  if (!result?.data) throw new Error("Missing Article file access response");
  return result.data;
}

export function blogArticlePrivateFiles(props: IProps) {
  return request<IArticlePrivateFiles>(
    props,
    articlePrivateFilesPath(props.articleId),
  );
}

export function blogArticlePrivateFilePlacements(props: IProps) {
  return request<IArticlePrivateFilePlacements>(
    props,
    articlePrivateFilePlacementsPath(props.articleId),
  );
}

export function blogArticlePrivateFileChange(props: IChangeProps) {
  const body = new FormData();
  if (props.data.action === "upload") {
    const { file, ...data } = props.data;
    body.set("data", JSON.stringify(data));
    body.set("file", file);
  } else {
    body.set("data", JSON.stringify(props.data));
  }
  return request<IArticlePrivateFiles>(
    props,
    articlePrivateFilesPath(props.articleId),
    body,
  );
}
