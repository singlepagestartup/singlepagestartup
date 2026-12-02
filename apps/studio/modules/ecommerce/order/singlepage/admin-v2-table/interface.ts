export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  bankQuote: JsonValue | null;
  walletCheckout: JsonValue | null;
  checkoutOrderId: string | null;
  walletReceiptId: string | null;
  fulfillmentWork: JsonValue | null;
  id: string;
  createdAt: string;
  updatedAt: string;
  variant: string;
  status: string;
  type: string;
  receipt: string;
  comment: string | null;
  subscriptionPeriodStartsAt: string | null;
  subscriptionPeriodEndsAt: string | null;
  subscriptionPeriodInvoiceId: string | null;
  subscriptionRevokedAt: string | null;
  paymentFailureCanceledAt: string | null;
  subscriptionSourceOrderId: string | null;
  subscriptionSourceInvoiceId: string | null;
  subscriptionSourceInterval: string | null;
  subscriptionScheduledStartsAt: string | null;
  subscriptionScheduledEndsAt: string | null;
  subscriptionProviderInvoiceId: string | null;
}

export const variant = "admin-v2-table";

export interface IProps {
  variant?: "admin-v2-table";
  empty?: boolean;
}

type IVariantInputs = NonNullable<IProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "admin-v2-table";
}

export interface IComponentPropsExtended extends IComponentProps {}
