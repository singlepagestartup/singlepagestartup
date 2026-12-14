import { ISpsComponentBase } from "@sps/ui-adapter";
import type { IArticlePrivateFilesSlot } from "../../interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps
  extends ISpsComponentBase, IArticlePrivateFilesSlot {
  variant: typeof variant;
  url: string;
}
