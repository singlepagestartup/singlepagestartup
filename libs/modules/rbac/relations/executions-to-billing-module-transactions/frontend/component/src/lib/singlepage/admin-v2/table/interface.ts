import type { IScopedRelationTable } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-table" as const;

export interface IStandaloneTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable?: never;
  billingModuleTransactionHref?: (id: string) => string;
  apiProps: {
    params: {
      filters: {
        and: [{ column: "executionId"; method: "eq"; value: string }];
      };
    };
  };
}

export interface IScopedTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable: IScopedRelationTable;
}

export type IComponentProps = IStandaloneTableProps | IScopedTableProps;
