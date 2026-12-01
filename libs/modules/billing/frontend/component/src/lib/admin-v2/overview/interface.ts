import type { ReactNode } from "react";
import { ISpsComponentBase } from "@sps/ui-adapter";

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  language?: string;
  renderCurrencySources?: (currencyId?: string) => ReactNode;
}
