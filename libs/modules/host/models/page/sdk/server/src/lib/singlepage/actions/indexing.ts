import {
  route,
  serverHost,
  type IIndexingCheck,
  type IIndexingPages,
  type IIndexingPagesInput,
  type IIndexingSubmission,
  type IIndexingScan,
  type IIndexingSubmitInput,
} from "@sps/host/models/page/sdk/model";
import {
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

export interface IIndexingProps {
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export interface IIndexingPageFindProps extends IIndexingProps {
  params: IIndexingPagesInput;
}
export interface IIndexingSubmitProps extends IIndexingProps {
  data: IIndexingSubmitInput;
}
async function request<T>(
  props: IIndexingProps,
  path: string,
  body: object,
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  headers.set("Content-Type", "application/json");
  const res = await fetch((props.host ?? serverHost) + route + path, {
    ...props.options,
    method: "POST",
    headers,
    credentials: "omit",
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const result = await responsePipe<{ data: T }>({ res });
  return transformResponseItem<T>(result);
}
export function indexingCheck(props: IIndexingProps = {}) {
  return request<IIndexingCheck>(props, "/indexing/check", {});
}
export function indexingScan(props: IIndexingProps = {}) {
  return request<IIndexingScan>(props, "/indexing/scan", {});
}
export function indexingPageFind(props: IIndexingPageFindProps) {
  return request<IIndexingPages>(props, "/indexing/pages", props.params);
}
export function indexingSubmit(props: IIndexingSubmitProps) {
  return request<IIndexingSubmission>(props, "/indexing/submit", props.data);
}
