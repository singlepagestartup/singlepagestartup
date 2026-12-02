import type { IModel } from "@sps/billing/models/transaction/sdk/model";
import type { IModel as TransactionsToWallets } from "@sps/billing/relations/transactions-to-wallets/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-details";

type RecordStatus = "pending" | "error" | "success";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  transactionId: string;
}

export interface IComponentPropsExtended extends IComponentProps {
  transaction?: IModel;
  currencyCode?: string;
  transactionsToWallets?: TransactionsToWallets;
  status: RecordStatus;
  walletsStatus?: RecordStatus;
  invalidId?: boolean;
}
