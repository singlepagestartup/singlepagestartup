import type { Wallet } from "../../fixtures";
export const variant = "money-list" as const;
export interface IComponentProps {
  wallets: Wallet[];
  personal?: boolean;
  language: "ru" | "en";
  onSelect: (wallet: Wallet) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
