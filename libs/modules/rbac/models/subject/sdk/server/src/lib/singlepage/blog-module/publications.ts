import {
  serverHost,
  publicationWorkspacePath,
  publicationProductsPath,
  publicationsPath,
  type IPublicationScope,
  type IPublicationSelection,
  type IPublicationCreateInput,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
  type IPublicationFileInput,
  type IPublicationProductCreateInput,
  type IPublicationWorkspace,
  type IPublicationDetail,
  type IPublicationProduct,
  type IPublicationProductsContext,
} from "@sps/rbac/models/subject/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IRequest {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface ICreate<T> extends IRequest, IPublicationScope {
  data: T;
}

export interface IEdit<T> extends ICreate<T> {
  articleId: string;
}

async function request<T>(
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
  if (!result?.data) throw new Error("Missing publication response");
  return result.data;
}

export function publicationWorkspace(props: IRequest & IPublicationSelection) {
  return request<IPublicationWorkspace>(publicationWorkspacePath(props), props);
}

export function publicationProducts(props: IRequest & IPublicationScope) {
  return request<IPublicationProductsContext>(
    publicationProductsPath(props),
    props,
  );
}

export function createPublicationProduct(
  props: ICreate<IPublicationProductCreateInput>,
) {
  return request<IPublicationProduct>(
    publicationProductsPath(props),
    props,
    "POST",
    props.data,
  );
}

export function createPublication(props: ICreate<IPublicationCreateInput>) {
  return request<IPublicationDetail>(
    publicationsPath(props),
    props,
    "POST",
    props.data,
  );
}

export function updatePublication(props: IEdit<IPublicationUpdateInput>) {
  return request<IPublicationDetail>(
    publicationsPath(props, props.articleId),
    props,
    "PATCH",
    props.data,
  );
}

export function savePublicationWidget(props: IEdit<IPublicationWidgetInput>) {
  return request<IPublicationDetail>(
    `${publicationsPath(props, props.articleId)}/widgets`,
    props,
    "POST",
    props.data,
  );
}

export function uploadPublicationFile(props: IEdit<IPublicationFileInput>) {
  const body = new FormData();
  body.set("file", props.data.file);
  body.set("orderIndex", String(props.data.orderIndex));
  return request<IPublicationDetail>(
    `${publicationsPath(props, props.articleId)}/files`,
    props,
    "POST",
    body,
  );
}
