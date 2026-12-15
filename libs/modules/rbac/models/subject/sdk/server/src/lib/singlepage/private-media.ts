import {
  customerWorkAttachmentPath,
  protectedFileContentPath,
  serverHost,
} from "@sps/rbac/models/subject/sdk/model";
import { z } from "zod";

const uuid = z.guid().transform((value) => value.toLowerCase());

export const privateMediaTarget = z.union([
  z.tuple([z.literal("files"), uuid]),
  z.tuple([z.literal("work"), uuid, uuid, uuid, uuid]),
]);

export type TPrivateMediaTarget = z.input<typeof privateMediaTarget>;

interface IPrivateMediaRequest {
  target: TPrivateMediaTarget;
  method: "GET" | "HEAD";
  accessToken: string;
  destination?: string | null;
  range: string | null;
  ifRange: string | null;
  signal: AbortSignal;
}

export async function privateMediaResponse(
  props: IPrivateMediaRequest,
): Promise<Response> {
  const target = privateMediaTarget.parse(props.target);
  const path =
    target[0] === "files"
      ? protectedFileContentPath("me", target[1])
      : customerWorkAttachmentPath(target[1], target[2], target[3], target[4]);
  const headers = new Headers({
    Authorization: `Bearer ${props.accessToken}`,
    "Accept-Encoding": "identity",
  });
  if (props.destination) headers.set("Sec-Fetch-Dest", props.destination);
  if (props.range) headers.set("Range", props.range);
  if (props.ifRange) headers.set("If-Range", props.ifRange);
  return fetch(serverHost + path, {
    method: props.method,
    headers,
    signal: props.signal,
    redirect: "error",
    cache: "no-store",
  });
}
