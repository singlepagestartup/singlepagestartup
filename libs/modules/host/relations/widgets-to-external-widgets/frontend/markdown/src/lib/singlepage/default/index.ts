import type { IContentRelationVariant } from "@sps/shared-frontend-api";

export { render } from "./Markdown";

export const policy = {
  parent: "host/models/widget",
  parentKey: "widgetId",
  childKey: "externalWidgetId",
  source: (row) =>
    typeof row.externalModule === "string"
      ? `${row.externalModule}/models/widget`
      : undefined,
} satisfies IContentRelationVariant;
