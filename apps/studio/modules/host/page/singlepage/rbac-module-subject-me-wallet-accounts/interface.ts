export const variant = "rbac-module-subject-me-wallet-accounts" as const;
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
  funded?: boolean;
  company?: boolean;
  storeId?: string;
  role?: "owner" | "manager" | "employee" | "finance" | "revoked";
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
