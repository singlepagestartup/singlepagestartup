import { nonPublicMarkdownRelation } from "@sps/shared-frontend-api";
import { render as renderDefault } from "./default";
import { render as renderHidden } from "./hidden";
import { render as renderAttachmentDefault } from "./attachment-default";
import { render as renderResultPreview } from "./result-preview";
import { render as renderResultOriginal } from "./result-original";
import { render as renderReceiptDefault } from "./receipt-default";
import { render as renderReceiptPrivate } from "./receipt-private";
import { render as renderReceiptTemplate } from "./receipt-template";

export const content = {
  ...nonPublicMarkdownRelation,
  renderers: {
    default: renderDefault,
    hidden: renderHidden,
    "attachment-default": renderAttachmentDefault,
    "result-preview": renderResultPreview,
    "result-original": renderResultOriginal,
    "receipt-default": renderReceiptDefault,
    "receipt-private": renderReceiptPrivate,
    "receipt-template": renderReceiptTemplate,
  },
};
