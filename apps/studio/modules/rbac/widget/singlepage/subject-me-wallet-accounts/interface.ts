export const variant = "subject-me-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  view?: "list" | "balance" | "no-bank";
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
