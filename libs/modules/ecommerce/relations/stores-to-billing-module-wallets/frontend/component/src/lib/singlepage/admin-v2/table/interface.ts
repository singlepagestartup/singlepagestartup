import type { IModel } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import type {
  IReadOnlyTableNavigation,
  IScopedRelationTable,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-table" as const;

interface IWalletNavigation extends IReadOnlyTableNavigation<IModel> {
  billingModuleWalletHref?: (id: string) => string;
}

export interface IStandaloneTableProps
  extends ISpsComponentBase, IWalletNavigation {
  variant: typeof variant;
  isServer: false;
  relationTable?: never;
  apiProps: {
    params: {
      filters: {
        and: [{ column: "storeId"; method: "eq"; value: string }];
      };
    };
  };
}

export interface IStoreWalletsProps extends IWalletNavigation {
  storeId: string;
  manageWalletAssignmentsHref?: string;
  language: string;
}

export interface IScopedTableProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  relationTable: IScopedRelationTable;
}

export type IComponentProps = IStandaloneTableProps | IScopedTableProps;
