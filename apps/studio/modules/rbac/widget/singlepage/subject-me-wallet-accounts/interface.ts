export const variant = "subject-me-wallet-accounts" as const;
export interface IComponentProps {
  variant?: typeof variant;
  scenario?: "bid-only" | "lost-response";
}
export interface IComponentPropsExtended extends IComponentProps {}
