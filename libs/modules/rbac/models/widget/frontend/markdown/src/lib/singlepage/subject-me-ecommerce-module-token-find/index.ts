import type { IContentModelVariant } from "@sps/shared-frontend-api";
import { walletTopups } from "../wallet-topups";
import { presentation } from "../projection";

export { render } from "./Markdown";

export const policy = {
  ...presentation,
  children: walletTopups,
} satisfies IContentModelVariant;
