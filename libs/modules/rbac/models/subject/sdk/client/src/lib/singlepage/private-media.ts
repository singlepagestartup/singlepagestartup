"use client";

import { readChatAttachmentBlob } from "@sps/shared-utils";
import type { TPrivateMediaTarget } from "@sps/rbac/models/subject/sdk/server";

export function privateMediaPath(target: TPrivateMediaTarget) {
  return `/api/private-media/${target.map(encodeURIComponent).join("/")}`;
}

interface IPrivateMediaRead {
  target: TPrivateMediaTarget;
  signal?: AbortSignal;
}

async function request(
  { target, signal }: IPrivateMediaRead,
  method: "GET" | "HEAD",
) {
  const response = await fetch(privateMediaPath(target), {
    method,
    signal,
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Media unavailable", { cause: response.status });
  }
  return response;
}

export async function privateMediaMetadata(props: IPrivateMediaRead) {
  const response = await request(props, "HEAD");
  const disposition = response.headers.get("Content-Disposition");
  const encodedName = disposition?.match(/;\s*filename\*=UTF-8''([^;]+)/i)?.[1];
  const mimeType = response.headers.get("Content-Type");
  if (!encodedName || !mimeType) throw new Error("Incomplete media metadata");
  return { name: decodeURIComponent(encodedName), mimeType };
}

export async function privateMediaDownload(
  props: IPrivateMediaRead & { maxBytes?: number },
) {
  const response = await request(props, "GET");
  return readChatAttachmentBlob(response, props.maxBytes);
}

export type { TPrivateMediaTarget };
