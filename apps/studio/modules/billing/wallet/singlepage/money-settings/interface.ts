import type { Wallet } from "../../fixtures";
export const variant = "money-settings" as const;
export interface IComponentProps {
  wallet?: Wallet;
  language: "ru" | "en";
  onSave: (wallet: Wallet) => void;
  onClose: () => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
