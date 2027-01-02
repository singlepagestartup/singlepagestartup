import type { Wallet } from "../../fixtures";
export const variant = "money-balance" as const;
export interface IComponentProps {
  wallet: Wallet;
  active?: Wallet["balances"][number];
  language: "en" | "ru";
  store?: boolean;
  bank?: string;
  noExchange?: string;
  depositHref?: string;
  linkTarget?: string;
  onTransfer: (source: HTMLButtonElement) => void;
  onSettings: () => void;
  onCurrency: (code: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
