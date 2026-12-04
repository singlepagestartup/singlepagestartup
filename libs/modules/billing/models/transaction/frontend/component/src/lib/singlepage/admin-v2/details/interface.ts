import type { QueryStatus } from "@tanstack/react-query";
import type { IModel as Currency } from "@sps/billing/models/currency/sdk/model";
import type { ITransactionDetails } from "@sps/billing/models/transaction/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-details";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  transactionId: string;
  transactionListHref?: string;
}

export interface IComponentPropsExtended extends IComponentProps {
  data?: ITransactionDetails;
  currency?: Pick<Currency, "slug">;
  status: QueryStatus;
  invalidId?: boolean;
}
