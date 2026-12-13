import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/widget/sdk/server";

const section = {
  fields: { title: 2, paragraphs: ["subtitle", "description"] },
} as const;

export const content = {
  api,
  variants: {
    "content-collection": section,
    "content-cta": section,
    "content-default": section,
    "content-definition-grid": section,
    "content-definition-grid-page": section,
    "content-ecommerce-default": { ...section, leaf: true },
    "content-faq": section,
    "content-feature-find-card": section,
    "content-feature-find-row": section,
    "content-feature-split": section,
    "content-feature-split-reverse": section,
    "content-form": {
      fields: { title: 1, paragraphs: ["description"] },
      leaf: true,
    },
    "content-help-default": {
      fields: { title: 2, paragraphs: ["description"] },
    },
    "content-hero": {
      fields: { title: 1, paragraphs: ["subtitle", "description"] },
    },
    "content-offer": section,
    "content-page-header": section,
    "content-project-context": section,
    "content-rich": section,
    "content-service-detail": section,
    "content-service-list": section,
    "content-showcase": section,
    "content-steps": section,
    default: { fields: { title: 1, paragraphs: ["subtitle", "description"] } },
    "footer-ai-chat": {},
    "footer-default": { fields: { paragraphs: ["description", "subtitle"] } },
    "navbar-default": {},
  },
} satisfies IContentModel;
