import type { Wallet } from "../../../wallet/fixtures";
export const variant = "money-balance" as const;
export interface IComponentProps {
  balance: Wallet["balances"][number];
  language: "en" | "ru";
  selected: boolean;
  onChange: (code: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
