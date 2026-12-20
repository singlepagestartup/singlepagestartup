export {
  type ISelectSchema as IModel,
  type IInsertSchema,
  insertSchema,
  selectSchema,
} from "@sps/website-builder/models/widget/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/website-builder/widgets";
export const protectedTextWidgetVariant = "content-protected-rich" as const;
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export const variants = [
  "content-wallet-accounts",
  "content-service-list",
  "content-service-detail",
  "hidden",
  "content-collection",
  "content-form",
  "content-hero",
  "content-feature-find-card",
  "content-social-chat-default",
  "content-ecommerce-default",
  "content-authentication-default",
  "content-help-default",
  "content-ai-chat-materials-processing",
  "footer-ai-chat",
  "navbar-default",
  "default",
  "content-default",
  "footer-default",
  "content-consultant",
  "content-cta",
  "content-definition-grid",
  "content-definition-grid-page",
  "content-faq",
  "content-feature-find-row",
  "content-feature-split",
  "content-feature-split-reverse",
  "content-offer",
  "content-offer-card",
  "content-page-header",
  "content-protected-rich",
  "content-rich",
  "content-showcase",
  "content-steps",
] as const;

export { publicationPrivateMaterialVariant } from "@sps/shared-utils";

export const publicationMaterialLimits = {
  items: 20,
  buttonsPerItem: 8,
  total: 40,
  title: 160,
  description: 4000,
  url: 2048,
} as const;

type TMaterialText = Partial<Record<"ru" | "en", string>>;

export interface IPublicationMaterialButton {
  relationId?: string;
  title: TMaterialText;
  url: string;
  fileStorageModuleFileId?: string;
}

export interface IPublicationMaterialItem {
  relationId?: string;
  title?: TMaterialText;
  description?: TMaterialText;
  url?: string;
  fileStorageModuleFileId?: string;
  buttons?: IPublicationMaterialButton[];
}

/** One owned Website Builder composition. File references are authorized separately. */
export interface IPublicationMaterial {
  kind: "slider" | "features" | "buttons" | "media" | "logotype";
  items: IPublicationMaterialItem[];
}

export function publicationMaterialFileIds(material: IPublicationMaterial) {
  const ids = new Set<string>();
  for (const item of material.items) {
    if (item.fileStorageModuleFileId) ids.add(item.fileStorageModuleFileId);
    for (const button of item.buttons ?? []) {
      if (button.fileStorageModuleFileId)
        ids.add(button.fileStorageModuleFileId);
    }
  }
  return ids;
}
