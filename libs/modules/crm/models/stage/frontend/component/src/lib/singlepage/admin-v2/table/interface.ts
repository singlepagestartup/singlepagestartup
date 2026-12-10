import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export const variant = "admin-v2-table" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  detailsForm: (
    props: ISpsComponentBase & { data?: { id: string } },
  ) => ReactNode;
}

export interface IComponentPropsExtended extends IComponentProps {}
