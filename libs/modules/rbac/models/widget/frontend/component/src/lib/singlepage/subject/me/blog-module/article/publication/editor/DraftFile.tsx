"use client";

import { useCallback } from "react";
import {
  api as subjectApi,
  privateMediaPath,
} from "@sps/rbac/models/subject/sdk/client";
import type { IPublicationFile } from "@sps/rbac/models/subject/sdk/model";
import {
  publicPublicationImageId,
  publicPublicationVideoId,
  publicPublicationDownloadId,
} from "@sps/file-storage/models/file/sdk/model";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/client";
import { FilePreview } from "@sps/ui-adapter";
export interface ISelectedFile {
  id: string;
  file: File;
  purpose?: IPublicationFile["purpose"];
}

interface IDraftFileProps {
  id: string;
  language: string;
  saved: IPublicationFile[];
  selected: ISelectedFile[];
  inline?: boolean;
  downloadOnly?: boolean;
  name?: string;
  slide?: boolean;
}

export function DraftFile({
  language,
  id,
  saved,
  selected,
  inline = true,
  downloadOnly,
  name: originalName,
  slide,
}: IDraftFileProps) {
  const local = selected.find((entry) => entry.id === id)?.file;
  const stored = saved.find((entry) => entry.id === id);
  const publicFile =
    publicPublicationImageId(id) ||
    publicPublicationVideoId(id) ||
    publicPublicationDownloadId(id);
  const src = publicFile
    ? new URL(id, NEXT_PUBLIC_API_SERVICE_URL).href
    : undefined;
  const download = useCallback(
    (signal?: AbortSignal, maxBytes?: number) =>
      src
        ? fileStorageModuleFileApi.download({ src, signal })
        : subjectApi.privateMediaDownload({
            target: ["files", id],
            signal,
            maxBytes,
          }),
    [id, src],
  );
  const name =
    local?.name || stored?.name || originalName || (src && id.split("/").pop());
  if (!name) return null;
  const mimeType = local?.type || stored?.mimeType;
  const preview = (
    <FilePreview
      language={language}
      src={src}
      availability={downloadOnly ? "download-only" : undefined}
      className={
        slide ? "size-full [&_img]:size-full [&_img]:object-contain" : undefined
      }
      name={name}
      mimeType={mimeType}
      localFile={local}
      streamSrc={stored ? privateMediaPath(["files", id]) : undefined}
      videoPlaybackOnly={Boolean(stored) && !downloadOnly}
      onDownload={stored || (src && downloadOnly) ? download : undefined}
      layout={downloadOnly ? "row" : inline ? "inline" : "rail"}
    />
  );
  const fileId = stored?.id || publicFile;
  return fileId ? (
    <div
      data-module="file-storage"
      data-model="file"
      data-id={fileId}
      data-variant={stored ? "private" : "default"}
      className="contents"
    >
      {preview}
    </div>
  ) : (
    preview
  );
}
