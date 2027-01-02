export const variant = "rbac-module-subject-me-money" as const;
export type IAccountView =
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
  empty?: boolean;
  view?: IAccountView;
  walletId?: string;
  transactionId?: string;
  funded?: boolean;
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
