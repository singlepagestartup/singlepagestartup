import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/file-storage/models/file/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderGenerateTemplateOpengraphImageDefault } from "./generate-template-opengraph-image-default";
import { render as renderGenerateTemplateEcommerceOrderReceiptDefault } from "./generate-template-ecommerce-order-receipt-default";
import { render as renderGenerateTemplateEcommerceProductAttachmentDefault } from "./generate-template-ecommerce-product-attachment-default";
import { render as renderGenerateTemplateSocialModuleMessageAttachmentStart } from "./generate-template-social-module-message-attachment-start";
import { render as renderDefaultSocialModulePersonalAssistant } from "./default-social-module-personal-assistant";
import { render as renderPublicationInlineImage } from "./publication-inline-image";
import { render as renderPublicationInlineVideo } from "./publication-inline-video";

import { render as renderPublicationProtected } from "./publication-protected";

import { render as renderDownload } from "./publication-inline-download";
export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: policyDefault,
  },
  renderers: {
    "publication-inline-download": renderDownload,
    "publication-protected": renderPublicationProtected,
    default: renderDefault,
    hidden: renderHidden,
    "generate-template-opengraph-image-default":
      renderGenerateTemplateOpengraphImageDefault,
    "generate-template-ecommerce-order-receipt-default":
      renderGenerateTemplateEcommerceOrderReceiptDefault,
    "generate-template-ecommerce-product-attachment-default":
      renderGenerateTemplateEcommerceProductAttachmentDefault,
    "generate-template-social-module-message-attachment-start":
      renderGenerateTemplateSocialModuleMessageAttachmentStart,
    "default-social-module-personal-assistant":
      renderDefaultSocialModulePersonalAssistant,
    "publication-inline-image": renderPublicationInlineImage,
    "publication-inline-video": renderPublicationInlineVideo,
  },
} satisfies IContentModel;
