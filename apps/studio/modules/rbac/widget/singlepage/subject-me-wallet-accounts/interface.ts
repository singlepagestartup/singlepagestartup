export const variant = "subject-me-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  scenario?:
    | "negative-balance"
    | "bid-only"
    | "lost-response"
    | "first-owner"
    | "second-owner"
    | "access-revoked"
    | "access-denied"
    | "history-only";
}
export interface IComponentPropsExtended extends IComponentProps {}
