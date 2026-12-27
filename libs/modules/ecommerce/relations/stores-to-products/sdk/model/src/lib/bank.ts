export interface IBankFee {
  side?: "bid" | "ask";
  recipientStoreId?: string;
  offerId?: string;
  kind: "fixed" | "percentage";
  value: string;
  payer: "sender" | "recipient";
  basis: "source" | "target";
  refundable: boolean;
}
export interface IBankPublication {
  storeId: string;
  offerId: string;
  currencyId?: string;
  baseCurrencyId?: string;
  quoteCurrencyId?: string;
  bid?: string;
  ask?: string;
  validUntil?: string;
  fees: IBankFee[];
  quoteSeconds: number;
}
export interface IBankQuoteRequest {
  payoutStoreId?: string;
  fundingStoreId?: string;
  senderWalletId: string;
  recipientWalletId: string;
  storeId?: string;
  offerId?: string;
  operationType: "transfer" | "exchange";
  currencyId: string;
  targetCurrencyId: string;
  quantity: string;
  mode: "debit" | "credit";
  purpose: string;
}
export interface IBankCharge extends IBankFee {
  orderLineId?: string;
  id: string;
  amount: string;
  currencyId: string;
  formula: string;
  quantity: string;
  payerWalletId: string;
  recipientWalletId: string;
  recipientAssignmentId: string;
  [key: string]: unknown;
}
export interface IBankQuote extends IBankQuoteRequest {
  sourceAssignmentId?: string;
  sourceStoreId?: string;
  targetAssignmentId?: string;
  fundingAssignmentId?: string;
  id: string;
  offerId: string;
  storeId: string;
  sku: string;
  productId: string;
  versionId: string;
  side: "bid" | "ask" | "transfer";
  rate: string;
  publishedAt: string;
  expiresAt: string;
  sourcePrecision: number;
  targetPrecision: number;
  sourceAmount: string;
  targetAmount: string;
  debit: string;
  credit: string;
  senderAssignmentId: string;
  recipientAssignmentId: string;
  payoutAssignmentId?: string;
  exchangeSourceAssignmentId?: string;
  exchangeTargetAssignmentId?: string;
  charges: IBankCharge[];
}
