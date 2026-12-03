export {
  type ISelectSchema as IModel,
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/ecommerce/orders-to-file-storage-module-files";
export const variants = [
  "default",
  "attachment-default",
  "result-preview",
  "result-original",
  "receipt-default",
  "receipt-private",
  "receipt-template",
  "hidden",
] as const;
export const editableOrderFileVariants = [
  "default",
  "attachment-default",
  "hidden",
] as const;

export function isEditableOrderFileLink(data: {
  id?: string;
  variant?: unknown;
}) {
  return editableOrderFileVariants.some((variant) => variant === data.variant);
}

export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
