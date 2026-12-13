import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { policy as article } from "../default";

export { render } from "./Markdown";

export const policy = {
  ...article,
  fields: article.card,
} satisfies IContentModelVariant;
