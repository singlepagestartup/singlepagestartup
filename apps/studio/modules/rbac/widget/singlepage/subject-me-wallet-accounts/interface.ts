export const variant = "subject-me-wallet-accounts" as const;
export type IWalletView =
  | "list"
  | "balance"
  | "no-bank"
  | "transactions"
  | "transaction"
  | "settings"
  | "transfer"
  | "exchange";
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  view?: IWalletView;
  walletId?: string;
  transactionId?: string;
  funded?: boolean;
  company?: boolean;
  storeId?: string;
  role?: "owner" | "manager" | "employee" | "finance" | "revoked";
  onNavigate?: (view: IWalletView) => void;
  empty?: boolean;
  longValues?: boolean;
  depositHref?: string;
  linkTarget?: "_self" | "_top";
  scenario?:
    | "bid-only"
    | "lost-response"
    | "first-owner"
    | "second-owner"
    | "access-revoked"
    | "access-denied"
    | "history-only";
}
export interface IComponentPropsExtended extends IComponentProps {}
