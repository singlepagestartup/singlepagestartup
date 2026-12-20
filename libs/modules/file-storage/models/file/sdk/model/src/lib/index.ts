export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/file-storage/models/file/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/file-storage/files";
export const privatePublicationFileVariant = "publication-protected";
export {
  publicationImageDirectory,
  publicPublicationImagePath,
  publicPublicationImageId,
} from "@sps/shared-utils";
export const publicationImageFileLimits = {
  maxFileBytes: 8 * 1024 * 1024,
  maxPixels: 24_000_000,
  maxDimension: 8192,
} as const;
export const isLegacyOrderReceipt = ({ adminTitle }: { adminTitle?: string }) =>
  /^Ecommerce Module \| Order [\da-f-]+ \| Receipt$/i.test(adminTitle ?? "");
export {
  variants,
  publicPublicationImageVariant,
  defaultSocialModulePersonalAssistantVariant,
} from "./variants";
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
