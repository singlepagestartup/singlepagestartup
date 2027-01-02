export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/file-storage/models/file/backend/repository/database";
import {
  API_SERVICE_URL,
  UUID_VALUE_REGEX,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/file-storage/files";
export function fileContentPath(id: string) {
  if (!UUID_VALUE_REGEX.test(id)) throw new TypeError("Invalid file ID");
  return route + "/" + id + "/content";
}
export {
  editorImageDirectory as editorImageDirectory,
  editorVideoDirectory as editorVideoDirectory,
  publicEditorImagePath as publicEditorImagePath,
  publicEditorImageId as publicEditorImageId,
  publicEditorVideoId as publicEditorVideoId,
  publicEditorVideoPath as publicEditorVideoPath,
  editorDraftImageId as editorDraftImageId,
  isEditorPhotoFile as isEditorPhotoFile,
  editorPhotoAccept as editorPhotoAccept,
  editorPhotoMimeTypes as editorPhotoMimeTypes,
} from "@sps/shared-utils";
export const editorDownloadDirectory =
  "file-storage/dynamic/publication-downloads";
export function publicEditorDownloadPath(fileId: string) {
  return "/public/" + editorDownloadDirectory + "/" + fileId + ".bin";
}

export function publicEditorDownloadId(src: string) {
  const id = src.slice(-40, -4);
  return UUID_VALUE_REGEX.test(id) &&
    id === id.toLowerCase() &&
    src === publicEditorDownloadPath(id)
    ? id
    : undefined;
}

export const editorVideoMaxBytes = 50 * 1024 * 1024;
export const editorImageFileLimits = {
  maxFileBytes: 8 * 1024 * 1024,
  maxPixels: 24_000_000,
  maxDimension: 8192,
} as const;
export const isLegacyOrderReceipt = ({ adminTitle }: { adminTitle?: string }) =>
  /^Ecommerce Module \| Order [\da-f-]+ \| Receipt$/i.test(adminTitle ?? "");
export * from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
