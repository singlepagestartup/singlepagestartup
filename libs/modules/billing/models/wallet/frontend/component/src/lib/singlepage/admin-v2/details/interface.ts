import type { IWalletAdminRecord } from "@sps/billing/models/wallet/sdk/model";
import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "admin-v2-details";

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  walletId: string;
}

export interface IComponentPropsExtended extends IComponentProps {
  record?: IWalletAdminRecord;
  busy: boolean;
  error: boolean;
  invalidId?: boolean;
  pagination?: IWalletHistoryPagination;
}

interface IWalletHistoryPagination {
  page: number;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}
