import type { Wallet } from "../../fixtures";
export const variant = "money-create-revenue" as const;
export interface IComponentProps {
  language: "ru" | "en";
  wallets: Wallet[];
  onCreate: (wallet: Wallet) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
