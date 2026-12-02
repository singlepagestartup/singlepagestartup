import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export const variant = "admin-v2-table";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  url: string;
}

export interface IComponentPropsExtended extends IComponentProps {
  recordsTable: ReactNode;
}
