import type { ISpsComponentBase } from "@sps/ui-adapter";

export type IBillingAdminModel =
  | "payment-intent"
  | "invoice"
  | "currency"
  | "wallet"
  | "transaction"
  | "widget";

export type IBillingAdminModelHrefs = Record<IBillingAdminModel, string>;

export interface IComponentProps extends ISpsComponentBase {
  model?: IBillingAdminModel;
  modelHrefs: IBillingAdminModelHrefs;
  walletId?: string;
  transactionId?: string;
  walletHref?: (id: string) => string;
  transactionHref?: (id: string) => string;
}
