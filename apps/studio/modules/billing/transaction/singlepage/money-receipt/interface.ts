import type { Transaction } from "../../../wallet/fixtures";
export const variant = "money-receipt" as const;
export interface IComponentProps {
  receipt: Transaction;
  language: "ru" | "en";
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
