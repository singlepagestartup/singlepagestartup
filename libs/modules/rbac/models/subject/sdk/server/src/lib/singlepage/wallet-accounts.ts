import {
  route,
  serverHost,
  type IWalletOverview,
  type IWalletCommand,
  type IWalletCommandResults,
} from "@sps/rbac/models/subject/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

export interface IAccountRequest {
  id: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}
export interface IWalletCommandRequest<
  C extends IWalletCommand,
> extends IAccountRequest {
  data: C;
}

async function request<T>(
  props: IAccountRequest,
  command?: IWalletCommand,
): Promise<T> {
  const headers = new Headers(props.options?.headers);
  if (command) headers.set("Content-Type", "application/json");
  const url = new URL(
    `${route}/${encodeURIComponent(props.id)}/billing-module/accounts`,
    props.host ?? serverHost,
  );
  const res = await fetch(url, {
    ...props.options,
    credentials: "include",
    method: command ? "POST" : "GET",
    headers,
    cache: "no-store",
    body: command ? JSON.stringify({ data: command }) : undefined,
  });
  const payload = await responsePipe<{ data: T }>({ res });
  if (!payload) throw new Error("Missing wallet response");
  return payload.data;
}
export function walletAccounts(props: IAccountRequest) {
  return request<IWalletOverview>(props);
}
export function walletCommand<C extends IWalletCommand>(
  props: IWalletCommandRequest<C>,
) {
  return request<IWalletCommandResults[C["operation"]]>(props, props.data);
}
