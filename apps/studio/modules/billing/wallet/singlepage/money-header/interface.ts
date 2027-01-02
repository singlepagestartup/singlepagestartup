import type { Wallet } from "../../fixtures";
export const variant = "money-header" as const;
export interface IComponentProps {
  wallet: Wallet;
  balance: Wallet["balances"][number];
  bank?: string;
  language: "en" | "ru";
  onBack: () => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
