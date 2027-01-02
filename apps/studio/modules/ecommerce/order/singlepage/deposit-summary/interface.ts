export const variant = "deposit-summary" as const;

export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  total: string;
  accountName: string;
  fee: string;
  balanceAfter: string;
  amountId?: string;
  checkoutSlot?: React.ReactNode;
}
export interface IComponentPropsExtended extends IComponentProps {}
