import type { Wallet } from "../../fixtures";
export const variant = "money-assignments" as const;
export interface IComponentProps {
  wallet: Wallet;
  language: "ru" | "en";
  update: (next: Wallet) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
