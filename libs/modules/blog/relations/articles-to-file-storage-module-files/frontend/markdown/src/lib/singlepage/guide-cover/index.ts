import type { IContentRelationVariant } from "@sps/shared-frontend-api";
import { placement } from "../default";

export { render } from "./Markdown";

export const policy = {
  ...placement,
  parentView: "guide-card",
} satisfies IContentRelationVariant;
