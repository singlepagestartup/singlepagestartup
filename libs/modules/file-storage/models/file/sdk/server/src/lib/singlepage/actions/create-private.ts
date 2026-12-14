import { serverHost, route } from "@sps/file-storage/models/file/sdk/model";
import { type NextRequestOptions, responsePipe } from "@sps/shared-utils";

export interface IProps {
  data: { file: File | Blob };
  host?: string;
  options?: Partial<NextRequestOptions>;
}

export interface IResult {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  variant: string;
  createdAt: string;
}

export async function action(props: IProps): Promise<IResult> {
  const { data, host = serverHost, options } = props;
  const body = new FormData();
  body.set("file", data.file);
  const response = await fetch(`${host}${route}/private`, {
    ...options,
    method: "POST",
    cache: "no-store",
    redirect: "error",
    body,
  });
  const result = await responsePipe<{ data: IResult }>({ res: response });
  if (!result?.data) {
    throw new Error("Private upload did not return File metadata");
  }
  return result.data;
}
