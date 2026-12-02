import {
  protectedFileContentPath,
  serverHost,
} from "@sps/rbac/models/subject/sdk/model";
import { responsePipe, type NextRequestOptions } from "@sps/shared-utils";

interface IRequest {
  id: string;
  fileId: string;
  host?: string;
  options?: Partial<NextRequestOptions>;
}

async function requestFile(
  { id, fileId, host = serverHost, options }: IRequest,
  method: "GET" | "HEAD",
) {
  const response = await fetch(host + protectedFileContentPath(id, fileId), {
    ...options,
    cache: "no-store",
    credentials: "include",
    method,
  });
  if (!response.ok) {
    await responsePipe({ res: response });
  }
  return response;
}

export async function protectedFileContent(props: IRequest) {
  const response = await requestFile(props, "GET");
  return response.blob();
}

export async function protectedFileContentHeaders(props: IRequest) {
  const response = await requestFile(props, "HEAD");
  return response.headers;
}
