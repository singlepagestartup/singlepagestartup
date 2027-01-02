export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  operationType: string | null;
  operationKey: string | null;
  eventAt: string | null;
  direction: string | null;
  purpose: string;
  kind: string;
  state: string;
  amount: string;
  advanceAmount: string;
  workAmount: string | null;
  providerAmount: string | null;
  chargeLabel: string | null;
  provider: string | null;
  providerInvoicePaymentId: string | null;
  providerChargeId: string | null;
  providerBalanceTransactionId: string | null;
  providerConfirmation: string | null;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
