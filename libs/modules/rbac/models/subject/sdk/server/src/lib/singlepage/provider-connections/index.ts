import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import type {
  IConnectionCommand,
  IProviderSettings,
  IProviderAssociationSettings,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import {
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

interface IRequestProps {
  id: string;
  storeId?: string;
  subjectId?: string;
  before?: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export interface IProps extends IRequestProps {
  storeId: string;
}
export interface ISubjectProps extends IRequestProps {
  subjectId: string;
}
export interface IChangeProps extends IRequestProps {
  data: IConnectionCommand;
}
export type IResult = IProviderSettings;
export interface IChangeResult {
  id: string;
}

async function request<T>(
  props: IRequestProps,
  data?: IConnectionCommand,
  view?: "associations",
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  headers.set("Content-Type", "application/json");
  const path = [
    props.id,
    ...(props.storeId ? ["stores", props.storeId] : []),
    "provider-connections",
  ]
    .map(encodeURIComponent)
    .join("/");
  const url = new URL(`${props.host ?? serverHost}${route}/${path}`);
  if (!data && props.before) {
    url.searchParams.set("before", props.before);
  }
  if (!data && props.subjectId)
    url.searchParams.set("subjectId", props.subjectId);
  if (view && props.storeId) {
    url.searchParams.set("view", view);
  }
  const options: NextRequestOptions = {
    ...props.options,
    method: data ? "POST" : "GET",
    credentials: "include",
    next: props.options?.next ?? {},
    headers,
    cache: "no-store",
    body: data ? JSON.stringify({ data }) : undefined,
  };
  const requestUrl = url.toString();
  const res = await fetch(
    requestUrl,
    data ? options : await consistencyRequestOptions(requestUrl, options),
  );
  return transformResponseItem<T>(await responsePipe<{ data: T }>({ res }));
}
export function providerConnections(props: IProps) {
  return request<IResult>(props);
}
export function providerAssociationSettings(props: ISubjectProps | IProps) {
  return request<IProviderAssociationSettings>(
    props,
    undefined,
    "associations",
  );
}

export function changeProviderConnection(props: IChangeProps) {
  return request<IChangeResult>(props, props.data);
}
