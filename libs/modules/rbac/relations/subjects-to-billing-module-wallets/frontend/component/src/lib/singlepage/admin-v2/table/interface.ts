import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import type {
  IReadOnlyTableNavigation,
  IReadOnlyTableProps,
  IScopedRelationTable,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-table" as const;

interface IWalletTableActions
  extends
    IReadOnlyTableNavigation<IModel>,
    Pick<IReadOnlyTableProps<IModel>, "adminForm"> {}

export interface IStandaloneTableProps
  extends ISpsComponentBase, IWalletTableActions {
  variant: typeof variant;
  isServer: false;
  relationTable?: never;
  billingModuleWalletHref?: (id: string) => string;
  show?: "wallet" | "subject";
  apiProps: {
    params: {
      filters: {
        and: [
          {
            column: "subjectId" | "billingModuleWalletId";
            method: "eq";
            value: string;
          },
        ];
      };
    };
  };
}

export interface ISubjectWalletsProps extends IWalletTableActions {
  subjectId: string;
  billingModuleWalletHref?: (id: string) => string;
  language: string;
}

export interface IScopedTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable: IScopedRelationTable;
}

export type IComponentProps = IStandaloneTableProps | IScopedTableProps;
