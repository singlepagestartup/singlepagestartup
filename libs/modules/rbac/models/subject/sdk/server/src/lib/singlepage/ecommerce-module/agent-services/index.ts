import {
  agentServicesCatalogPath,
  route,
  serverHost,
  type IAgentServicesCatalog,
  type IAgentServicesConversations,
  type IAgentServicesResult,
  type TAgentServicesCommand,
} from "@sps/rbac/models/subject/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

export interface IAgentServicesRequest {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IAgentServicesCustomerRequest extends IAgentServicesRequest {
  id: string;
}

export interface IAgentServicesCommandProps extends IAgentServicesCustomerRequest {
  data: TAgentServicesCommand;
}

export function agentServicesConversationsPath(id: string) {
  return `${route}/${encodeURIComponent(id)}/agent-services/conversations`;
}

async function request<T>(
  path: string,
  { host = serverHost, options }: IAgentServicesRequest,
  data?: TAgentServicesCommand,
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (data) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(`${host}${path}`, {
    credentials: "include",
    ...options,
    headers,
    cache: "no-store",
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
  });
  const json = await responsePipe<{ data: T }>({ res });
  if (!json?.data) {
    throw new Error("The service storefront returned no data");
  }
  return json.data;
}

export function agentServicesCatalog(props: IAgentServicesRequest = {}) {
  return request<IAgentServicesCatalog>(
    `${route}${agentServicesCatalogPath}`,
    props,
  );
}

export function agentServicesConversations(
  props: IAgentServicesCustomerRequest,
) {
  return request<IAgentServicesConversations>(
    agentServicesConversationsPath(props.id),
    props,
  );
}

export function changeAgentServices(props: IAgentServicesCommandProps) {
  return request<IAgentServicesResult>(
    agentServicesConversationsPath(props.id),
    props,
    props.data,
  );
}
