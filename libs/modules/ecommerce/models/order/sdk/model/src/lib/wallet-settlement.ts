import type {
  IBankQuote,
  IBankCharge,
  IOfferCharge,
  IOfferDestination,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IOrderWorkCheckout } from "./work";
export interface IOrderProviderPayment {
  invoicePaymentId: string;
  amount: string;
  paymentId?: string;
  chargeId?: string;
  balanceTransactionId?: string;
}

export interface IOrderExchangeTerms {
  storeId: string;
  sku: string;
  offerId: string;
  versionId: string;
  rate: string;
  side: "bid" | "ask";
  sourceCurrencyId: string;
  targetCurrencyId: string;
  debit: string;
  credit: string;
}
export interface IWalletPurchaseQuote {
  payerAssignmentId?: string;
  payerStoreId?: string;
  id: string;
  payerWalletId: string;
  orderId: string;
  storeId: string;
  storeTitle: string;
  recipientWalletId: string;
  assignmentId: string;
  currencyId: string;
  amount: string;
  interval?: string;
  destination?: IOfferDestination;
  debit: string;
  credit: string;
  charges: IBankCharge[];
  expiresAt: string;
  offerVersion: string;
  lines: IOfferCharge[];
  work: IOrderWorkCheckout | null;
  servicing?: {
    storeId: string;
    senderAssignmentId: string;
    recipientAssignmentId: string;
  };
  bank?: IBankQuote;
}
