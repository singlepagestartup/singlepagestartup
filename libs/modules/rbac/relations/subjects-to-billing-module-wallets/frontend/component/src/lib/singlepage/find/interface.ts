import type { IModel } from "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/model";
import type {
  IReadOnlyTableNavigation,
  IReadOnlyTableProps,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

interface IWalletTableActions
  extends
    IReadOnlyTableNavigation<IModel>,
    Pick<IReadOnlyTableProps<IModel>, "adminForm"> {}

export interface IComponentProps
  extends ISpsComponentBase, IWalletTableActions {
  variant: typeof variant;
  isServer: false;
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
