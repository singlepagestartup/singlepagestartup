import {
  route,
  serverHost,
  type IStorefrontConversations,
  type IStorefrontResult,
  type TStorefrontCommand,
} from "@sps/rbac/models/subject/sdk/model";
import {
  prepareFormDataToSend,
  responsePipe,
  type NextRequestOptions,
} from "@sps/shared-utils";

export interface IStorefrontRequest {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IStorefrontCustomerRequest extends IStorefrontRequest {
  id: string;
  storeId?: string;
}

export interface IStorefrontCommandProps extends IStorefrontCustomerRequest {
  data: TStorefrontCommand;
  files?: File[];
}

export function storefrontConversationsPath(id: string, storeId = "primary") {
  return `${route}/${encodeURIComponent(id)}/ecommerce-module/stores/${encodeURIComponent(storeId)}/conversations`;
}

async function request<T>(
  path: string,
  { host = serverHost, options }: IStorefrontRequest,
  data?: TStorefrontCommand,
  files?: File[],
): Promise<T> {
  const headers = new Headers(options?.headers);
  let body: FormData | string | undefined;
  if (data && files?.length) {
    headers.delete("content-type");
    body = prepareFormDataToSend({ data: { ...data, files } });
  } else if (data) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(data);
  }
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    headers,
    cache: "no-store",
    method: data ? "POST" : "GET",
    body,
  });
  const json = await responsePipe<{ data: T }>({ res });
  if (!json?.data) {
    throw new Error("The storefront returned no data");
  }
  return json.data;
}

export function storefrontConversations(props: IStorefrontCustomerRequest) {
  return request<IStorefrontConversations>(
    storefrontConversationsPath(props.id, props.storeId),
    props,
  );
}

export function changeStorefrontConversation(props: IStorefrontCommandProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId),
    props,
    props.data,
    props.files,
  );
}
