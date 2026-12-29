import { route, serverHost } from "@sps/rbac/models/subject/sdk/model";
import type {
  providerConnectBody,
  providerRotateBody,
  providerFundBody,
  providerReconcileBody,
  IProviderSettings,
  IProviderAssociationSettings,
} from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import {
  consistencyRequestOptions,
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";

import type { z } from "zod";
interface IRequestProps {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export type IResult = IProviderSettings;
export interface IChangeResult {
  id: string;
}
async function request<T>(
  props: IRequestProps,
  method: "POST" | "PATCH" | "GET" | "DELETE",
  segments: string[],
  data?: object,
  params?: Record<string, string>,
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  if (data) headers.set("Content-Type", "application/json");
  const path = [props.id, ...segments].map(encodeURIComponent).join("/");
  const url = new URL(`${props.host ?? serverHost}${route}/${path}`);
  if (params) url.search = new URLSearchParams(params).toString();
  const options: NextRequestOptions = {
    ...props.options,
    method,
    credentials: "include",
    next: props.options?.next ?? {},
    headers,
    cache: "no-store",
    body: data ? JSON.stringify({ data }) : undefined,
  };
  const requestUrl = url.toString();
  const res = await fetch(
    requestUrl,
    method === "GET"
      ? await consistencyRequestOptions(requestUrl, options)
      : options,
  );
  return transformResponseItem<T>(await responsePipe<{ data: T }>({ res }));
}
export interface IStoreAgentProviderConnectionsProps extends IRequestProps {
  storeId: string;
  agentSubjectId: string;
}
export function storeAgentProviderConnections(
  props: IStoreAgentProviderConnectionsProps,
) {
  return request<IProviderAssociationSettings>(props, "GET", [
    "stores",
    props.storeId,
    "agents",
    props.agentSubjectId,
    "provider-connections",
  ]);
}
export interface IConnectStoreProviderProps extends IRequestProps {
  storeId: string;
  agentSubjectId: string;
  data: z.infer<typeof providerConnectBody>;
}
export function connectStoreProvider(props: IConnectStoreProviderProps) {
  return request<IChangeResult>(
    props,
    "POST",
    [
      "stores",
      props.storeId,
      "agents",
      props.agentSubjectId,
      "provider-connections",
    ],
    props.data,
  );
}
export interface IRotateStoreProviderProps extends IRequestProps {
  storeId: string;
  agentSubjectId: string;
  connectionId: string;
  data: z.infer<typeof providerRotateBody>;
}
export function rotateStoreProvider(props: IRotateStoreProviderProps) {
  return request<IChangeResult>(
    props,
    "PATCH",
    [
      "stores",
      props.storeId,
      "agents",
      props.agentSubjectId,
      "provider-connections",
      props.connectionId,
    ],
    props.data,
  );
}
export interface IRevokeStoreProviderProps extends IRequestProps {
  storeId: string;
  agentSubjectId: string;
  connectionId: string;
  expectedVersion: string;
}
export function revokeStoreProvider(props: IRevokeStoreProviderProps) {
  return request<IChangeResult>(
    props,
    "DELETE",
    [
      "stores",
      props.storeId,
      "agents",
      props.agentSubjectId,
      "provider-connections",
      props.connectionId,
    ],
    undefined,
    { expectedVersion: props.expectedVersion },
  );
}
export interface IAdminAgentProviderConnectionsProps extends IRequestProps {
  agentSubjectId: string;
}
export function adminAgentProviderConnections(
  props: IAdminAgentProviderConnectionsProps,
) {
  return request<IProviderAssociationSettings>(props, "GET", [
    "agents",
    props.agentSubjectId,
    "provider-connections",
  ]);
}
export interface IConnectAdminProviderProps extends IRequestProps {
  agentSubjectId: string;
  data: z.infer<typeof providerConnectBody>;
}
export function connectAdminProvider(props: IConnectAdminProviderProps) {
  return request<IChangeResult>(
    props,
    "POST",
    ["agents", props.agentSubjectId, "provider-connections"],
    props.data,
  );
}
export interface IRotateAdminProviderProps extends IRequestProps {
  agentSubjectId: string;
  connectionId: string;
  data: z.infer<typeof providerRotateBody>;
}
export function rotateAdminProvider(props: IRotateAdminProviderProps) {
  return request<IChangeResult>(
    props,
    "PATCH",
    [
      "agents",
      props.agentSubjectId,
      "provider-connections",
      props.connectionId,
    ],
    props.data,
  );
}
export interface IRevokeAdminProviderProps extends IRequestProps {
  agentSubjectId: string;
  connectionId: string;
  expectedVersion: string;
}
export function revokeAdminProvider(props: IRevokeAdminProviderProps) {
  return request<IChangeResult>(
    props,
    "DELETE",
    [
      "agents",
      props.agentSubjectId,
      "provider-connections",
      props.connectionId,
    ],
    undefined,
    { expectedVersion: props.expectedVersion },
  );
}
export interface IProviderConnectionsProps extends IRequestProps {
  storeId: string;
  before?: string;
}
export function providerConnections(props: IProviderConnectionsProps) {
  return request<IResult>(
    props,
    "GET",
    ["stores", props.storeId, "provider-connections"],
    undefined,
    props.before ? { before: props.before } : undefined,
  );
}
export interface IProviderAssociationSettingsProps extends IRequestProps {
  storeId: string;
}
export function providerAssociationSettings(
  props: IProviderAssociationSettingsProps,
) {
  return request<IProviderAssociationSettings>(props, "GET", [
    "stores",
    props.storeId,
    "provider-connections",
    "associations",
  ]);
}
export interface IReconcileStoreProviderProps extends IRequestProps {
  storeId: string;
  connectionId: string;
  executionId: string;
  data: z.infer<typeof providerReconcileBody>;
}
export function reconcileStoreProvider(props: IReconcileStoreProviderProps) {
  return request<IChangeResult>(
    props,
    "POST",
    [
      "stores",
      props.storeId,
      "provider-connections",
      props.connectionId,
      "executions",
      props.executionId,
      "reconciliation",
    ],
    props.data,
  );
}
export interface IFundStoreProviderProps extends IRequestProps {
  storeId: string;
  connectionId: string;
  executionId: string;
  taskId: string;
  data: z.infer<typeof providerFundBody>;
}
export function fundStoreProvider(props: IFundStoreProviderProps) {
  return request<IChangeResult>(
    props,
    "POST",
    [
      "stores",
      props.storeId,
      "provider-connections",
      props.connectionId,
      "executions",
      props.executionId,
      "tasks",
      props.taskId,
      "advances",
    ],
    props.data,
  );
}
