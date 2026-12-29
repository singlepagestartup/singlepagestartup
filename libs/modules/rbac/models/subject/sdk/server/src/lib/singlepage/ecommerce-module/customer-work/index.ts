import {
  route,
  serverHost,
  customerWorkAttachmentPath,
  type ICustomerWorkScope,
  type ICustomerWorkView,
  customerWorkPaths,
  type ICustomerWorkInputs,
  type ICustomerWorkOfferScope,
  type ICustomerWorkOfferAvailability,
} from "@sps/rbac/models/subject/sdk/model";
import {
  customerWorkTelegramCheckoutPath,
  type ICustomerWorkTelegramCheckoutRequest,
} from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";
import {
  readChatAttachmentBlob,
  responsePipe,
  type NextRequestOptions,
} from "@sps/shared-utils";

interface IRequest {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IReadProps extends IRequest, ICustomerWorkScope {}
export interface IAvailabilityProps extends IRequest, ICustomerWorkOfferScope {}
export interface IOrderProps extends IRequest {
  storeId: string;
  orderId: string;
}
export interface IThreadProps extends IRequest {
  threadId: string;
}
export interface IAttachmentProps extends IThreadProps {
  messageId: string;
  attachmentId: string;
  maxBytes?: number;
}
export interface ICustomerWorkProps<
  K extends keyof ICustomerWorkInputs,
> extends IRequest {
  data: ICustomerWorkInputs[K];
}

function endpoint(host: string, id: string, storeId: string) {
  return `${host}${route}/${encodeURIComponent(id)}/stores/${encodeURIComponent(storeId)}/customer-work`;
}

async function read<T>(
  props: IRequest & { storeId: string },
  path: string,
): Promise<T> {
  const { id, storeId, host = serverHost, options } = props;
  const res = await fetch(`${endpoint(host, id, storeId)}/${path}`, {
    credentials: "include",
    ...options,
    cache: "no-store",
    method: "GET",
    next: { revalidate: 0 },
  } as NextRequestOptions);
  const json = await responsePipe<{ data: T }>({ res });
  if (!json || !("data" in json)) {
    throw new Error("Customer work returned no data");
  }
  return json.data;
}

export function customerWork(props: IReadProps) {
  return read<ICustomerWorkView>(props, customerWorkPaths.customerWork(props));
}
export function customerWorkAvailability(props: IAvailabilityProps) {
  return read<ICustomerWorkOfferAvailability>(
    props,
    customerWorkPaths.customerWorkAvailability(props),
  );
}
export function customerWorkForOrder(props: IOrderProps) {
  return read<ICustomerWorkView | null>(
    props,
    customerWorkPaths.customerWorkForOrder(props),
  );
}
export async function customerWorkForThread({
  id,
  threadId,
  host = serverHost,
  options,
}: IThreadProps) {
  const res = await fetch(
    `${host}${route}/${encodeURIComponent(id)}/customer-work/threads/${encodeURIComponent(threadId)}`,
    {
      credentials: "include",
      ...options,
      cache: "no-store",
      method: "GET",
    },
  );
  const json = await responsePipe<{ data: ICustomerWorkView }>({ res });
  if (!json?.data) {
    throw new Error("Customer work returned no data");
  }
  return json.data;
}

export async function customerWorkAttachment({
  id,
  threadId,
  messageId,
  attachmentId,
  maxBytes,
  host = serverHost,
  options,
}: IAttachmentProps) {
  const path = customerWorkAttachmentPath(
    id,
    threadId,
    messageId,
    attachmentId,
  );
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    cache: "no-store",
    method: "GET",
  });
  if (!res.ok) {
    await responsePipe({ res });
    throw new Error("Message attachment is unavailable");
  }
  return readChatAttachmentBlob(res, maxBytes);
}

async function writeCustomerWork(
  props: IRequest & { data: { storeId: string } },
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  data?: object,
): Promise<ICustomerWorkView> {
  const { id, host = serverHost, options } = props;
  const headers = new Headers(options?.headers);
  const url = endpoint(host, id, props.data.storeId) + "/" + path;
  if (data) headers.set("content-type", "application/json");
  const res = await fetch(url, {
    credentials: "include",
    ...options,
    headers,
    cache: "no-store",
    method,
    body: data ? JSON.stringify(data) : undefined,
  });
  const json = await responsePipe<{ data: ICustomerWorkView }>({ res });
  if (!json?.data) throw new Error("Customer work returned no data");
  return json.data;
}
export function askCustomerWork(props: ICustomerWorkProps<"askCustomerWork">) {
  const {
    storeId: _storeId,
    productId: _productId,
    offerId: _offerId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.askCustomerWork(props.data),
    "POST",
    data,
  );
}
export function addCustomerWork(props: ICustomerWorkProps<"addCustomerWork">) {
  const {
    storeId: _storeId,
    productId: _productId,
    offerId: _offerId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.addCustomerWork(props.data),
    "POST",
    data,
  );
}
export function openCustomerCartDiscussion(
  props: ICustomerWorkProps<"openCustomerCartDiscussion">,
) {
  const {
    storeId: _storeId,
    orderId: _orderId,
    productId: _productId,
    offerId: _offerId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.openCustomerCartDiscussion(props.data),
    "POST",
    data,
  );
}
export function enterCustomerOrderDiscussion(
  props: ICustomerWorkProps<"enterCustomerOrderDiscussion">,
) {
  const {
    storeId: _storeId,
    orderId: _orderId,
    taskId: _taskId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.enterCustomerOrderDiscussion(props.data),
    "POST",
    data,
  );
}
export function beginCustomerCheckout(
  props: ICustomerWorkProps<"beginCustomerCheckout">,
) {
  const { storeId: _storeId, taskId: _taskId, ...data } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.beginCustomerCheckout(props.data),
    "POST",
    data,
  );
}
export function answerCustomerCheckout(
  props: ICustomerWorkProps<"answerCustomerCheckout">,
) {
  const {
    storeId: _storeId,
    taskId: _taskId,
    messageId: _messageId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.answerCustomerCheckout(props.data),
    "POST",
    data,
  );
}
export function confirmCustomerCart(
  props: ICustomerWorkProps<"confirmCustomerCart">,
) {
  const {
    storeId: _storeId,
    taskId: _taskId,
    proposalId: _proposalId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.confirmCustomerCart(props.data),
    "POST",
    data,
  );
}
export function sendCustomerWorkMessage(
  props: ICustomerWorkProps<"sendCustomerWorkMessage">,
) {
  const { storeId: _storeId, taskId: _taskId, ...data } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.sendCustomerWorkMessage(props.data),
    "POST",
    data,
  );
}
export function requestCustomerHandoff(
  props: ICustomerWorkProps<"requestCustomerHandoff">,
) {
  const { storeId: _storeId, taskId: _taskId, ...data } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.requestCustomerHandoff(props.data),
    "POST",
    data,
  );
}
export function approveCustomerBudget(
  props: ICustomerWorkProps<"approveCustomerBudget">,
) {
  const { storeId: _storeId, taskId: _taskId, ...data } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.approveCustomerBudget(props.data),
    "POST",
    data,
  );
}
export function rememberCustomerWork(
  props: ICustomerWorkProps<"rememberCustomerWork">,
) {
  const { storeId: _storeId, taskId: _taskId, ...data } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.rememberCustomerWork(props.data),
    "POST",
    data,
  );
}
export function forgetCustomerWork(
  props: ICustomerWorkProps<"forgetCustomerWork">,
) {
  const params = new URLSearchParams({ operationKey: props.data.operationKey });
  return writeCustomerWork(
    props,
    customerWorkPaths.forgetCustomerWork(props.data) + "?" + params.toString(),
    "DELETE",
  );
}
export function updateCustomerWorkNote(
  props: ICustomerWorkProps<"updateCustomerWorkNote">,
) {
  const {
    storeId: _storeId,
    taskId: _taskId,
    sourceId: _sourceId,
    ...data
  } = props.data;
  return writeCustomerWork(
    props,
    customerWorkPaths.updateCustomerWorkNote(props.data),
    "PATCH",
    data,
  );
}
export async function customerWorkTelegramCheckout({
  data,
  host = serverHost,
  options,
}: Omit<IRequest, "id"> & {
  data: ICustomerWorkTelegramCheckoutRequest;
}): Promise<void> {
  const headers = new Headers(options?.headers);
  headers.set("content-type", "application/json");
  const res = await fetch(
    `${host}${route}${customerWorkTelegramCheckoutPath}`,
    {
      ...options,
      headers,
      cache: "no-store",
      method: "POST",
      body: JSON.stringify(data),
    },
  );
  if (!res.ok) {
    await responsePipe({ res });
  }
}
