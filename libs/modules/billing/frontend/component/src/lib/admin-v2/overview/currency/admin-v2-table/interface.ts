import type { ReactNode } from "react";
import { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-table" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  url: string;
  language?: string;
  renderCurrencySources?: (currencyId: string) => ReactNode;
}
