import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/feature",
  parentKey: "featureId",
  parentVariants: [
    "card",
    "definition-card",
    "definition-checklist",
    "definition-item",
    "demo-handoff",
    "demo-project",
    "landing-disclosure",
    "landing-followup",
    "landing-introduction",
    "step",
  ],
  childKey: "buttonsArrayId",
  source: "website-builder/models/buttons-array",
} satisfies IContentRelationVariant;
