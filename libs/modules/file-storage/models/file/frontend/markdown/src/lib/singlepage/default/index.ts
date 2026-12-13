import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { visibleMedia } from "./Markdown";

export { render } from "./Markdown";

export const policy = { visible: visibleMedia } satisfies IContentModelVariant;
