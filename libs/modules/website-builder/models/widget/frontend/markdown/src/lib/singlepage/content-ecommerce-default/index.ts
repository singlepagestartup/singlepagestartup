import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { section } from "../projection";

export { render } from "./Markdown";

export const policy = { ...section, leaf: true } satisfies IContentModelVariant;
