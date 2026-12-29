import {
  route,
  serverHost,
  type IStorefrontConversations,
  type IStorefrontResult,
  type IStorefrontDialogInput,
  type IStorefrontOpenConsultationInput,
  type IStorefrontOrderProductInput,
  type IStorefrontDialogOrderInput,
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

export function storefrontConversationsPath(id: string, storeId = "primary") {
  return `${route}/${encodeURIComponent(id)}/ecommerce-module/stores/${encodeURIComponent(storeId)}/conversations`;
}

async function request<T>(
  path: string,
  { host = serverHost, options }: IStorefrontRequest,
  data?: object,
  files?: File[],
  method: "POST" | "PATCH" | "DELETE" | "GET" = "POST",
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
    method,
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
    undefined,
    undefined,
    "GET",
  );
}

export interface IStorefrontDialogProps extends IStorefrontCustomerRequest {
  data: IStorefrontDialogInput;
  files?: File[];
}
export function storefrontDialog(props: IStorefrontDialogProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) + `/dialog`,
    props,
    props.data,
    props.files,
    "POST",
  );
}

export interface IStorefrontOpenConsultationProps extends IStorefrontCustomerRequest {
  data: IStorefrontOpenConsultationInput;
}
export function storefrontOpenConsultation(
  props: IStorefrontOpenConsultationProps,
) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) + `/consultations`,
    props,
    props.data,
    undefined,
    "POST",
  );
}

export interface IStorefrontOrderProductProps extends IStorefrontCustomerRequest {
  productId: string;
  data: Omit<IStorefrontOrderProductInput, "productId">;
}
export function storefrontOrderProduct(props: IStorefrontOrderProductProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) +
      `/products/${encodeURIComponent(props.productId)}/orders`,
    props,
    props.data,
    undefined,
    "POST",
  );
}

export interface IStorefrontOrderRecommendationProps extends IStorefrontCustomerRequest {
  messageId: string;
  productId: string;
}
export function storefrontOrderRecommendation(
  props: IStorefrontOrderRecommendationProps,
) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) +
      `/messages/${encodeURIComponent(props.messageId)}/products/${encodeURIComponent(props.productId)}/orders`,
    props,
    undefined,
    undefined,
    "POST",
  );
}

export interface IStorefrontDialogOrderProps extends IStorefrontCustomerRequest {
  messageId: string;
  productId: string;
  data: Omit<IStorefrontDialogOrderInput, "productId" | "messageId">;
}
export function storefrontDialogOrder(props: IStorefrontDialogOrderProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) +
      `/messages/${encodeURIComponent(props.messageId)}/products/${encodeURIComponent(props.productId)}/order-replies`,
    props,
    props.data,
    undefined,
    "POST",
  );
}

export interface IStorefrontResumeProps extends IStorefrontCustomerRequest {
  taskId: string;
}
export function storefrontResume(props: IStorefrontResumeProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) +
      `/${encodeURIComponent(props.taskId)}/selection`,
    props,
    undefined,
    undefined,
    "PATCH",
  );
}

export type IStorefrontExitProps = IStorefrontCustomerRequest;
export function storefrontExit(props: IStorefrontExitProps) {
  return request<IStorefrontResult>(
    storefrontConversationsPath(props.id, props.storeId) + `/selection`,
    props,
    undefined,
    undefined,
    "DELETE",
  );
}
