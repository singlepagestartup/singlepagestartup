export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  operationType: string | null;
  operationKey: string | null;
  purpose: string;
  kind: string;
  state: string;
  amount: number | string;
  advanceAmount: number | string;
  workAmount: number | string | null;
  providerAmount: number | string | null;
  chargeLabel: string | null;
  provider: string | null;
  providerInvoicePaymentId: string | null;
  providerChargeId: string | null;
  providerBalanceTransactionId: string | null;
  providerConfirmation: string | null;
}

export const variant = "admin-v2-table";
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
