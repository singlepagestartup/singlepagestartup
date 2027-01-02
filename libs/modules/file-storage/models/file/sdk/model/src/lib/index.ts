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
export function publicationContentPath(id: string) {
  if (!UUID_VALUE_REGEX.test(id))
    throw new TypeError("Invalid publication file ID");
  return route + "/" + id + "/publication-content";
}
export {
  editorImageDirectory as publicationImageDirectory,
  editorVideoDirectory as publicationVideoDirectory,
  publicEditorImagePath as publicPublicationImagePath,
  publicEditorImageId as publicPublicationImageId,
  publicEditorVideoId as publicPublicationVideoId,
  publicEditorVideoPath as publicPublicationVideoPath,
  editorDraftImageId as publicationDraftImageId,
  isEditorPhotoFile as isPublicationPhotoFile,
  editorPhotoAccept as publicationPhotoAccept,
  editorPhotoMimeTypes as publicationPhotoMimeTypes,
} from "@sps/shared-utils";
export const publicationDownloadDirectory =
  "file-storage/dynamic/publication-downloads";
export function publicPublicationDownloadPath(fileId: string) {
  return "/public/" + publicationDownloadDirectory + "/" + fileId + ".bin";
}

export function publicPublicationDownloadId(src: string) {
  const id = src.slice(-40, -4);
  return UUID_VALUE_REGEX.test(id) &&
    id === id.toLowerCase() &&
    src === publicPublicationDownloadPath(id)
    ? id
    : undefined;
}

export const publicationVideoMaxBytes = 50 * 1024 * 1024;
export const publicationImageFileLimits = {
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
