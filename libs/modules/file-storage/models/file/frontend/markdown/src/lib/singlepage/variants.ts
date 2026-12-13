import type { IContentModel } from "@sps/shared-frontend-api";
import { api } from "@sps/file-storage/models/file/sdk/server";
import { policy as policyDefault, render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderGenerateTemplateOpengraphImageDefault } from "./generate-template-opengraph-image-default";
import { render as renderGenerateTemplateEcommerceOrderReceiptDefault } from "./generate-template-ecommerce-order-receipt-default";
import { render as renderGenerateTemplateEcommerceProductAttachmentDefault } from "./generate-template-ecommerce-product-attachment-default";
import { render as renderGenerateTemplateSocialModuleMessageAttachmentStart } from "./generate-template-social-module-message-attachment-start";
import { render as renderDefaultSocialModulePersonalAssistant } from "./default-social-module-personal-assistant";

export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: policyDefault,
  },
  renderers: {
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
  },
} satisfies IContentModel;
