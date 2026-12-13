import type { IContentModel } from "@sps/shared-backend-api";
import { api } from "@sps/website-builder/models/feature/sdk/server";

const feature = {
  fields: { title: 3, paragraphs: ["subtitle", "description"] },
} as const;

export const content = {
  api,
  variants: {
    card: feature,
    "context-heading": feature,
    "context-note": feature,
    "context-project-heading": feature,
    "context-result": feature,
    "copy-request": feature,
    default: feature,
    "definition-card": feature,
    "definition-checklist": feature,
    "definition-item": feature,
    "demo-document": feature,
    "demo-handoff": feature,
    "demo-project": feature,
    document: feature,
    dropdown: feature,
    selectable: feature,
    step: feature,
  },
} satisfies IContentModel;
