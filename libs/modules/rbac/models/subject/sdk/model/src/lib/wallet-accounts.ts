import { z } from "zod";
import type {
  IOrderExchangeTerms,
  IOrderProviderPayment,
} from "@sps/ecommerce/models/order/sdk/model";
import type { IBankFee } from "@sps/ecommerce/relations/stores-to-products/sdk/model";

const id = z.uuid();
const decimal = z
  .string()
  .max(100)
  .regex(/^\d+(?:\.\d+)?$/);
const quantity = decimal.refine(
  (value) => /[1-9]/.test(value),
  "Enter a positive amount",
);
const key = z.string().trim().min(1).max(160);
const policy = {
  mode: z.enum(["single", "multi"]),
  currencyIds: z.array(id).min(1).max(256),
};
const assignment = z.enum([
  "servicing",
  "revenue",
  "work-funding",
  "bank-settlement",
  "exchange",
  "commission",
]);
const fee = z.strictObject({
  side: z.enum(["bid", "ask"]).optional(),
  kind: z.enum(["fixed", "percentage"]),
  value: decimal,
  payer: z.enum(["sender", "recipient"]),
  basis: z.enum(["source", "target"]),
  refundable: z.boolean(),
  recipientStoreId: id.optional(),
  offerId: id.optional(),
});

export const createWalletSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  ...policy,
});
export const storeWalletsSchema = z.strictObject({ storeId: id });
export const storeWalletAssignmentsSchema = z.strictObject({ storeId: id });
export const createStoreRevenueAccountSchema = z.strictObject({
  storeId: id,
  currencyId: id,
});
export const assignStoreWalletSchema = z.strictObject({
  storeId: id,
  walletId: id,
  sourceStoreId: id.optional(),
  role: assignment.exclude(["servicing"]),
  currencyId: id.optional(),
});
export const endStoreWalletAssignmentSchema = z.strictObject({
  assignmentId: id,
  storeId: id,
  walletId: id,
});
export const publishOfferPriceSchema = z.strictObject({
  storeId: id,
  offerId: id,
  baseCurrencyId: id.optional(),
  quoteCurrencyId: id.optional(),
  currencyId: id.optional(),
  bid: quantity.nullish(),
  ask: quantity.nullish(),
  fees: z.array(fee).max(16),
  quoteSeconds: z.number().int().positive(),
  validUntil: z.iso.datetime().optional(),
});
export const offerPriceHistorySchema = z.strictObject({
  storeId: id,
  offerId: id,
  at: z.iso.datetime().optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  limit: z.coerce.number<number>().int().min(1).max(1000).optional(),
});
export const walletSchema = z.strictObject({ walletId: id });
export const walletHistorySchema = z.strictObject({
  walletId: id,
  before: id.optional(),
  limit: z.coerce.number<number>().int().min(1).max(100).default(50),
});
export const updateWalletCurrencyPolicySchema = z.strictObject({
  walletId: id,
  ...policy,
});
export const startWalletServicingSchema = z.strictObject({
  walletId: id,
  bankId: id,
});
export const endWalletServicingSchema = z.strictObject({
  walletId: id,
  assignmentId: id,
});
const quote = {
  walletId: id,
  recipientWalletId: id,
  offerId: id.optional(),
  currencyId: id,
  targetCurrencyId: id,
  quantity,
  mode: z.enum(["debit", "credit"]),
  purpose: z.string().trim().min(1).max(180),
};
const transfer = {
  ...quote,
  purpose: quote.purpose.refine(
    (value) => value !== "payout",
    "Use the payout route",
  ),
};
export const quoteWalletTransferSchema = z.strictObject(transfer);
const confirmation = { walletId: id, quoteId: id, operationKey: key };
export const confirmWalletTransferSchema = z.strictObject({ ...confirmation });
export const quoteWalletExchangeSchema = z.strictObject({ ...quote });
export const confirmWalletExchangeSchema = z.strictObject({ ...confirmation });
export const quoteWalletFundingSchema = z.strictObject({
  fundingStoreId: id,
  ...quote,
});
export const confirmWalletFundingSchema = z.strictObject({
  fundingStoreId: id,
  ...confirmation,
});
export const prepareWalletPaymentSchema = z.strictObject({
  orderId: id,
  currencyId: id,
  walletId: id,
  offerId: id.optional(),
});
export const confirmWalletPaymentSchema = z.strictObject({
  walletId: id,
  orderId: id,
  currencyId: id,
  operationKey: key,
  paymentIntentId: id,
});
export const storeWalletSchema = z.strictObject({ storeId: id, walletId: id });
export const storeWalletHistorySchema = z.strictObject({
  storeId: id,
  walletId: id,
  before: id.optional(),
  limit: z.coerce.number<number>().int().min(1).max(100).default(50),
});
export const updateStoreWalletCurrencyPolicySchema = z.strictObject({
  storeId: id,
  walletId: id,
  ...policy,
});
export const startStoreWalletServicingSchema = z.strictObject({
  storeId: id,
  walletId: id,
  bankId: id,
});
export const endStoreWalletServicingSchema = z.strictObject({
  storeId: id,
  walletId: id,
  assignmentId: id,
});
export const quoteStoreWalletTransferSchema = z.strictObject({
  storeId: id,
  ...transfer,
});
export const confirmStoreWalletTransferSchema = z.strictObject({
  storeId: id,
  ...confirmation,
});
export const quoteStoreWalletExchangeSchema = z.strictObject({
  storeId: id,
  ...quote,
});
export const confirmStoreWalletExchangeSchema = z.strictObject({
  storeId: id,
  ...confirmation,
});
export const quoteStoreWalletFundingSchema = z.strictObject({
  storeId: id,
  fundingStoreId: id,
  ...quote,
});
export const confirmStoreWalletFundingSchema = z.strictObject({
  storeId: id,
  fundingStoreId: id,
  ...confirmation,
});
export const quoteStoreWalletPayoutSchema = z.strictObject({
  storeId: id,
  ...quote,
  purpose: z.literal("payout"),
});
export const confirmStoreWalletPayoutSchema = z.strictObject({
  storeId: id,
  ...confirmation,
});
export const prepareStoreWalletPaymentSchema = z.strictObject({
  storeId: id,
  orderId: id,
  currencyId: id,
  walletId: id,
  offerId: id.optional(),
});
export const confirmStoreWalletPaymentSchema = z.strictObject({
  storeId: id,
  walletId: id,
  orderId: id,
  currencyId: id,
  operationKey: key,
  paymentIntentId: id,
});
export const checkoutWalletOptionsSchema = z.strictObject({
  orderId: id,
  currencyId: id,
  offerId: id.optional(),
});
export const cancelSubscriptionRenewalSchema = z.strictObject({ orderId: id });
export const orderPaymentsSchema = z.strictObject({ orderId: id });
export const storeOrderPaymentsSchema = z.strictObject({
  storeId: id,
  orderId: id,
});
export const allocateOrderPayoutSchema = z.strictObject({
  storeId: id,
  transactionId: id,
  orderId: id,
  orderLineId: id.optional(),
  amount: quantity,
  currencyId: id,
});
export const recordOrderWorkExpenseSchema = z.strictObject({
  storeId: id,
  transactionId: id,
  orderId: id,
  orderLineId: id.optional(),
  amount: quantity,
  currencyId: id,
});

export interface IAccountWallet {
  id: string;
  ownerId?: string;
  storeId?: string;
  actions: string[];
  primary: boolean;
  title: string;
  bank: { id: string; title: string; assignmentId?: string } | null;
  allowedCurrencyIds?: string[] | null;
  mode: "single" | "multi" | null;
  balances: {
    currencyId: string;
    total: string;
    held: string;
    available: string;
  }[];
}
export type TStoreSettlementWalletRole = Exclude<
  z.infer<typeof assignment>,
  "servicing"
>;

export interface IStoreSettlementWallet extends IAccountWallet {
  storeId: string;
  balances: {
    currencyId: string;
    code: string;
    precision: number;
    roles: TStoreSettlementWalletRole[];
    acceptsTransfers: boolean;
    total: string;
    held: string;
    available: string;
  }[];
}
export interface IAccountOffer {
  id: string;
  sku?: string;
  fees?: IBankFee[];
  quoteSeconds?: number;
  validUntil?: string | null;
  storeId: string;
  storeTitle: string;
  versionId: string;
  baseCurrencyId: string;
  quoteCurrencyId: string;
  startsAt?: string;
  endsAt?: string | null;
  bid: string | null;
  ask: string | null;
}
export interface IAccountReceipt {
  id: string;
  kind: string;
  createdAt: string;
  storeId?: string;
  storeTitle?: string;
  workPayer?: "customer" | "store-owner";
  agentSubjectId?: string;
  initiatorId?: string;
  walletIds: string[];
  status?: string;
  purpose?: string;
  versionId?: string;
  offerId?: string;
  rate?: string;
  monetaryQuantity?: string;
  reservationAmounts?: {
    walletId: string;
    amount: string;
    currencyId: string;
    advance?: boolean;
    chargedAmount?: string;
  }[];
  historicalTerms?: "recorded" | "unknown";
  fees?: {
    id: string;
    amount: string;
    currencyId: string;
    refundable: boolean | null;
    formula?: string;
    payer?: "sender" | "recipient";
    recipientStoreId?: string;
  }[];
  totals?: {
    walletId: string;
    currencyId: string;
    debited: string;
    credited: string;
    net: string;
  }[];

  movements: { walletId: string; currencyId: string; amount: string }[];
}
export interface IWalletOverview {
  preferredWalletId?: string;
  depositPaymentProviders?: string[];
  servicingBanks?: { id: string; title: string }[];
  wallets: IAccountWallet[];
  currencies: { id: string; code: string; title: string; precision: number }[];
  offers: IAccountOffer[];
  stores: { id: string; title: string }[];
}
export interface IAccountQuote {
  id: string;
  storeId: string;
  versionId: string;
  expiresAt: string;
  quantity?: string;
  mode?: "debit" | "credit";
  sourceAmount?: string;
  targetAmount?: string;
  sourcePrecision?: number;
  targetPrecision?: number;
  offerId?: string;
  sku?: string;
  rate?: string;
  side?: "bid" | "ask" | "transfer";
  debit: { currencyId: string; amount: string };
  credit: { currencyId: string; amount: string };
  fees: {
    kind?: IBankFee["kind"];
    value?: string;
    currencyId: string;
    amount: string;
    payer: "sender" | "recipient";
    formula?: string;
    quantity?: string;
    refundable?: boolean;
    recipientStoreId?: string;
    offerId?: string;
    recipientWalletId?: string;
  }[];
}
export interface IAccountPayment {
  receiptId: string;
  orderId?: string;
}
export interface IAccountOrderMovement {
  invoiceId?: string;
  transactionId?: string | null;
  provider?: string;
  providerPaymentId?: string;
  providerChargeId?: string;
  providerBalanceTransactionId?: string;
  providerPayments?: IOrderProviderPayment[];
  exchangeTerms?: IOrderExchangeTerms;
  feePayer?: "sender" | "recipient";
  feeRecipientStoreId?: string;
  originalReceiptId?: string;
  refundedAmount?: string;
  allocationStatus?: "unallocated" | "legacy";
  id: string;
  receiptId: string;
  source: "wallet" | "external";
  purpose: string;
  amount: string;
  currencyId: string;
}
export interface IAccountPaymentPreview {
  storeId?: string;
  bankOffers?: { offerId: string; sku: string }[];
  walletId: string;
  totalDebit: string;
  netCredit: string;
  fees: IAccountQuote["fees"];
}

export interface IWalletSubscriptionTerms {
  interval?: string;
  startsWalletSubscription?: boolean;
}

export interface IWalletResults {
  preparePayment: IAccountPaymentPreview &
    IWalletSubscriptionTerms & {
      paymentIntentId: string;
      expiresAt: string;
      orderId: string;
      currencyId: string;
      storeTitle: string;
      amount: string;
    };
  history: { items: IAccountReceipt[]; nextCursor: string | null };
  storeAccounts: {
    id: string;
    storeId: string;
    walletId: string;
    role: z.infer<typeof assignment>;
    currencyId: string | null;
    sharedRevenue?: boolean;
  }[];
  storeWallets: IStoreSettlementWallet[];
  allocate: { id: string };
  checkoutOptions:
    | (IWalletSubscriptionTerms & {
        storeId: string;
        storeTitle: string;
        currencyId: string;
        amount: string;
        wallets: IAccountPaymentPreview[];
      })
    | null;
  create: { id: string };
  policy: { id: string };
  createStoreRevenueAccount: { id: string };
  assign: { id: string };
  endAssignment: { id: string };
  publish: { id: string };
  quote: IAccountQuote;
  confirm: IAccountPayment;
  pay: IAccountPayment & { paymentIntentId: string };
  cancelSubscriptionRenewal: { orderId: string };
  orderPayments: IAccountOrderMovement[];
  priceHistory: IAccountOffer[];
}

export const walletPaths = {
  wallets: "/billing-module/wallets",
  storeWallets: (data: { storeId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/billing-module/wallets`,
  storeWalletAssignments: (data: { storeId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/billing-module/wallet-assignments`,
  offerPriceHistory: (data: { storeId: string; offerId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/offers/${encodeURIComponent(data.offerId)}/price-history`,
  wallet: (data: { walletId: string }) =>
    `/billing-module/wallets/${encodeURIComponent(data.walletId)}`,
  walletHistory: (data: { walletId: string }) =>
    `/billing-module/wallets/${encodeURIComponent(data.walletId)}/history`,
  storeWallet: (data: { storeId: string; walletId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/billing-module/wallets/${encodeURIComponent(data.walletId)}`,
  storeWalletHistory: (data: { storeId: string; walletId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/billing-module/wallets/${encodeURIComponent(data.walletId)}/history`,
  checkoutWalletOptions: (data: { orderId: string }) =>
    `/ecommerce-module/orders/${encodeURIComponent(data.orderId)}/wallet-options`,
  orderPayments: (data: { orderId: string }) =>
    `/ecommerce-module/orders/${encodeURIComponent(data.orderId)}/payments`,
  storeOrderPayments: (data: { storeId: string; orderId: string }) =>
    `/ecommerce-module/stores/${encodeURIComponent(data.storeId)}/orders/${encodeURIComponent(data.orderId)}/payments`,
};
