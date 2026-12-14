import {
  blogArticlePrivateWidgetsPath,
  blogArticlePrivateWidgetSettingsPath,
  serverHost,
  type IArticlePrivateWidgetChange,
  type IArticlePrivateWidgetSettings,
  type IArticlePrivateWidgets,
} from "@sps/rbac/models/subject/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IProps {
  articleId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IChangeProps extends IProps {
  data: IArticlePrivateWidgetChange;
}

async function request<T>(
  path: string,
  { host = serverHost, options }: IProps,
  data?: IArticlePrivateWidgetChange,
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (data) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    headers,
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify({ data }) : undefined,
    cache: "no-store",
    redirect: "error",
    next: { ...options?.next, revalidate: 0 },
  });
  const result = await responsePipe<{ data: T }>({ res });
  if (!result?.data) {
    throw new Error("Missing Article Widget access response");
  }
  return result.data;
}

export function blogArticlePrivateWidgets(props: IProps) {
  return request<IArticlePrivateWidgets>(
    blogArticlePrivateWidgetsPath(props.articleId),
    props,
  );
}

export function blogArticlePrivateWidgetSettings(props: IProps) {
  return request<IArticlePrivateWidgetSettings>(
    blogArticlePrivateWidgetSettingsPath(props.articleId),
    props,
  );
}

export function changeBlogArticlePrivateWidgets(props: IChangeProps) {
  return request<IArticlePrivateWidgetSettings>(
    blogArticlePrivateWidgetSettingsPath(props.articleId),
    props,
    props.data,
  );
}
