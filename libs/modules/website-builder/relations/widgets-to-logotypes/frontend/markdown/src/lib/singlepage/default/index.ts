import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "website-builder/models/widget",
  parentKey: "widgetId",
  parentVariants: ["navbar-default", "footer-default", "footer-ai-chat"],
  childKey: "logotypeId",
  source: "website-builder/models/logotype",
} satisfies IContentRelationVariant;
