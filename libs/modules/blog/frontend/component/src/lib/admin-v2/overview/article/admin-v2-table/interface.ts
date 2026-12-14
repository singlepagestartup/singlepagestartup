import { ISpsComponentBase } from "@sps/ui-adapter";
import type { IArticlePrivateContentSlots } from "../../interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps
  extends ISpsComponentBase, IArticlePrivateContentSlots {
  variant: typeof variant;
  url: string;
}
