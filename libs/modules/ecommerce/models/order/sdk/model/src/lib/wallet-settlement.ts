import type {
  IBankQuote,
  IBankCharge,
  IOfferCharge,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IOrderWorkCheckout } from "./work";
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
  id: string;
  actorId: string;
  payerId: string;
  payerWalletId: string;
  orderId: string;
  storeId: string;
  storeTitle: string;
  recipientId: string;
  recipientWalletId: string;
  assignmentId: string;
  currencyId: string;
  amount: string;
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
