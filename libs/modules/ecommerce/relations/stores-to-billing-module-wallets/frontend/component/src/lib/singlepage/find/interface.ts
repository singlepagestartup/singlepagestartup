import type { IModel } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/sdk/model";
import type { IReadOnlyTableNavigation } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

interface IWalletNavigation extends IReadOnlyTableNavigation<IModel> {
  billingModuleWalletHref?: (id: string) => string;
}

export interface IComponentProps extends ISpsComponentBase, IWalletNavigation {
  variant: typeof variant;
  isServer: false;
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
