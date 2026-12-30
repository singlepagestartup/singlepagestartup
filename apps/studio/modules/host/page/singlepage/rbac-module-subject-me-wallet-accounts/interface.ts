export const variant = "rbac-module-subject-me-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  empty?: boolean;
  view?: "list" | "balance" | "no-bank";
  state?: "ready" | "loading" | "error";
  longValues?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
