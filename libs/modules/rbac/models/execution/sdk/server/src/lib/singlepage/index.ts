import { factory } from "@sps/shared-frontend-server-api";
import {
  API_SERVICE_URL,
  responsePipe,
  transformResponseItem,
  type NextRequestOptions,
} from "@sps/shared-utils";
import {
  cronRoute,
  knowledgeIndexRoute,
  type IKnowledgeIndexInput,
  type IKnowledgeIndexResult,
  type IModel,
  route,
  serverHost,
  query,
} from "@sps/rbac/models/execution/sdk/model";

export type IProps = {};

export type IResult = {};

export interface IRequestOptions {
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IQueueKnowledgeIndexProps extends IRequestOptions {
  id: string;
  data: IKnowledgeIndexInput;
}

async function queueKnowledgeIndex({
  host = API_SERVICE_URL,
  id,
  data,
  options,
}: IQueueKnowledgeIndexProps) {
  const headers = new Headers(options?.headers);
  headers.set("Content-Type", "application/json");
  const res = await fetch(host + knowledgeIndexRoute(id), {
    ...options,
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers,
    body: JSON.stringify(data),
  });
  const response = await responsePipe<{ data: IKnowledgeIndexResult }>({ res });
  return transformResponseItem<IKnowledgeIndexResult>(response);
}

async function runCron({
  host = API_SERVICE_URL,
  options,
}: IRequestOptions = {}) {
  const res = await fetch(host + cronRoute, {
    ...options,
    method: "POST",
    cache: "no-store",
  });
  if (!res.ok) {
    await responsePipe({ res });
  }
}

export const api = {
  ...factory<IModel>({
    route,
    host: serverHost,
    params: query,
    options: { cache: "no-store" },
  }),
  /** @summary Queue knowledge indexing for a store task. The ID in the execution route identifies the signed-in Subject. */
  queueKnowledgeIndex,
  /** @summary Run scheduled execution processing. This may start pending work. */
  runCron,
};
