export const variant = "money-operation" as const;
export interface IComponentProps {
  kind: "transfer" | "exchange";
  currency: string;
  symbol?: string;
  language?: "en" | "ru";
  bank?: string;
  available: string;
  lostResponse?: boolean;
  confirmationError?: string;
  revokeAccess?: () => void;
  onComplete?: (result: {
    id: string;
    debit: bigint;
    credit: bigint;
    creditCode: string;
    purpose: string;
    recipientName: string;
    fee: bigint;
  }) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
