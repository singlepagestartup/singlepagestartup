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

export const walletCommandSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("create"),
    title: z.string().trim().min(1).max(120),
    ...policy,
  }),
  z.strictObject({ operation: z.literal("policy"), walletId: id, ...policy }),
  z.strictObject({
    operation: z.literal("createStoreRevenueAccount"),
    storeId: id,
    currencyId: id,
  }),
  z.strictObject({
    operation: z.literal("assign"),
    storeId: id,
    walletId: id,
    role: assignment,
    currencyId: id.optional(),
  }),
  z.strictObject({
    operation: z.literal("endAssignment"),
    id,
    storeId: id,
    walletId: id,
  }),
  z.strictObject({
    operation: z.literal("quote"),
    kind: z.enum(["exchange", "transfer"]),
    payoutStoreId: id.optional(),
    fundingStoreId: id.optional(),
    walletId: id,
    recipientWalletId: id,
    offerId: id.optional(),
    currencyId: id,
    targetCurrencyId: id,
    quantity,
    mode: z.enum(["debit", "credit"]),
    purpose: z.string().trim().min(1).max(180),
  }),
  z.strictObject({
    operation: z.literal("confirm"),
    walletId: id,
    quoteId: id,
    operationKey: key,
  }),
  z.strictObject({
    operation: z.literal("publish"),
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
  }),
  z.strictObject({
    operation: z.literal("priceHistory"),
    storeId: id,
    offerId: id,
    at: z.iso.datetime().optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    limit: z.number().int().min(1).max(1000).optional(),
  }),
  z.strictObject({
    operation: z.literal("history"),
    walletId: id,
    before: id.optional(),
    limit: z.number().int().min(1).max(100).default(50),
  }),
  z.strictObject({ operation: z.literal("storeAccounts"), storeId: id }),
  z.strictObject({ operation: z.literal("storeWallets"), storeId: id }),
  z.strictObject({
    operation: z.literal("allocate"),
    storeId: id,
    transactionId: id,
    orderId: id,
    orderLineId: id.optional(),
    amount: quantity,
    currencyId: id,
    purpose: z.enum(["payout", "work-expense"]),
  }),
  z.strictObject({
    operation: z.literal("checkoutOptions"),
    orderId: id,
    currencyId: id,
    offerId: id.optional(),
  }),
  z.strictObject({
    operation: z.literal("preparePayment"),
    orderId: id,
    currencyId: id,
    walletId: id,
    offerId: id.optional(),
  }),
  z.strictObject({
    operation: z.literal("pay"),
    walletId: id,
    orderId: id,
    currencyId: id,
    operationKey: key,
    paymentIntentId: id,
  }),
  z.strictObject({
    operation: z.literal("cancelSubscriptionRenewal"),
    orderId: id,
  }),
  z.strictObject({
    operation: z.literal("orderPayments"),
    orderId: id,
    storeId: id.optional(),
  }),
]);

export type IWalletCommand = z.infer<typeof walletCommandSchema>;
export interface IAccountWallet {
  id: string;
  ownerId: string;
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
export type TStoreSettlementWalletRole = "revenue" | "work-funding";

export interface IStoreSettlementWallet {
  id: string;
  title: string;
  bank: { id: string; title: string } | null;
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
  receipts: IAccountReceipt[];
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
  bankOffers?: { offerId: string; sku: string }[];
  walletId: string;
  totalDebit: string;
  netCredit: string;
  fees: IAccountQuote["fees"];
}

interface IWalletSubscriptionTerms {
  interval?: string;
  startsWalletSubscription?: boolean;
}

export interface IWalletCommandResults {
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

const walletReadOperations = [
  "history",
  "storeAccounts",
  "storeWallets",
  "orderPayments",
  "priceHistory",
  "checkoutOptions",
] as const satisfies readonly IWalletCommand["operation"][];
export type IWalletRead = Extract<
  IWalletCommand,
  { operation: (typeof walletReadOperations)[number] }
>;
export function isWalletRead(command: IWalletCommand): command is IWalletRead {
  return walletReadOperations.some(
    (operation) => command.operation === operation,
  );
}
