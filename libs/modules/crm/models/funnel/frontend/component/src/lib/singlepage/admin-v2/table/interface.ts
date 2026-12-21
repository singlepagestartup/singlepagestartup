import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";
import type { IScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";

export const variant = "admin-v2-table" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  adminForm?: (
    props: ISpsComponentBase & { data?: { id: string } },
  ) => ReactNode;
  detailsForm?: (
    props: ISpsComponentBase & { data?: { id: string } },
  ) => ReactNode;
  relationTable?: IScopedRelationTable;
}

export interface IComponentPropsExtended extends IComponentProps {}
