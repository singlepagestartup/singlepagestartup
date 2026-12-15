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
export const publicPublicationImageVariant = "publication-inline-image";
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

export const defaultSocialModulePersonalAssistantVariant =
  "default-social-module-personal-assistant";
export const isLegacyOrderReceipt = ({ adminTitle }: { adminTitle?: string }) =>
  /^Ecommerce Module \| Order [\da-f-]+ \| Receipt$/i.test(adminTitle ?? "");
export const variants = [
  "hidden",
  "default",
  publicPublicationImageVariant,
  "generate-template-opengraph-image-default",
  "generate-template-ecommerce-order-receipt-default",
  "generate-template-ecommerce-product-attachment-default",
  "generate-template-social-module-message-attachment-start",
  defaultSocialModulePersonalAssistantVariant,
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
