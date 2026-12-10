import type { IScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReactNode } from "react";

export const variant = "admin-v2-table";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable?: IScopedRelationTable;
  transactionHref?: (id: string) => string;
  walletHref?: (id: string) => string;
}

export interface IComponentPropsExtended extends IComponentProps {
  recordsTable: ReactNode;
}
