import type {
  IUnpricedOrderToProduct,
  IModel as IOrdersToProducts,
} from "@sps/ecommerce/relations/orders-to-products/sdk/model";
import type { IModel as IProduct } from "@sps/ecommerce/models/product/sdk/model";
import type {
  IOfferQuote,
  IModel as IOffer,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import type { IModel as IStore } from "@sps/ecommerce/models/store/sdk/model";
import type { IPurchaseSnapshot } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import type { IModel as IBillingModuleCurrency } from "@sps/billing/models/currency/sdk/model";
import type { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";

export const STORE_TEST_ORDER_VARIANT = "store-test";
export * from "./work";
export { orderDisplayStatus, orderStatusLabel } from "./status";
export { subscriptionIntervalLabel } from "./subscription-interval";

export interface IStoreOrderRow {
  id: string;
  status: string;
  createdAt: string;
  items?: Array<{
    id: string;
    quantity: number;
    product: Pick<IProduct, "id"> & {
      title: IProduct["title"] | null;
      name: string;
    };
  }>;
  total?: { amount: number; symbol: string; precision: number } | null;
}

export interface ICartDetails {
  fixedResultPrice?: boolean;
  maxLineQuantity: number;
  /** Currencies shared by every line; the persisted selection may be stale. */
  availableCurrencyIds?: string[];
  billingModuleCurrencyId?: string;
  unpriced?: IUnpricedOrderToProduct[];
  lines: (IOrdersToProducts & { product: IProduct | null })[];
  totals: { total: number; billingModuleCurrency: IBillingModuleCurrency }[];
  offerQuotes?: IOfferQuote[];
  offers?: (IOffer & { store: IStore | null })[];
}

export interface IPurchaseCharge extends IPurchaseSnapshot {
  orderLineId?: string;
}

/** Subject-scoped order history assembled from invoices, receipts and subscription orders. */
export interface IPurchaseDetails {
  storeWork?: { storeId: string; taskId: string };
  primaryProductSlug?: string;
  /** Whether the Subject may retry an unfinished payment by replacing the cart. */
  canRepeatPayment?: boolean;
  canPayNextPeriod?: boolean;
  canCancelSubscriptionRenewal?: boolean;
  canCancelWalletRenewal?: boolean;
  nextPeriod?: {
    orderId: string;
    status: string;
    startsAt?: string;
    endsAt?: string;
    paymentUrl?: string;
    totals: { total: number; billingModuleCurrency: IBillingModuleCurrency }[];
    requiresConfirmation: boolean;
    automaticWalletPayment?: boolean;
  };
  requiresReconciliation?: boolean;
  /** Existing hosted payment page for an open invoice owned by this Subject. */
  paymentUrl?: string;
  unpriced?: IUnpricedOrderToProduct[];
  totals: { total: number; billingModuleCurrency: IBillingModuleCurrency }[];
  receipts: IFileStorageModuleFile[];
  protectedReceipts?: Array<{ id: string; path: string }>;
  charges?: IPurchaseCharge[];
  invoiceShares?: {
    invoiceId: string;
    invoiceAmount: number;
    amount: number | null;
    currencyId: string;
    orderIds: string[];
    showSharedTotal: boolean;
    status: string;
  }[];
}

export {
  type IInsertSchema,
  type ISelectSchema as IModel,
  insertSchema,
  selectSchema,
} from "@sps/ecommerce/models/order/backend/repository/database";
import {
  API_SERVICE_URL,
  NEXT_PUBLIC_API_SERVICE_URL,
  NextRequestOptions,
  REVALIDATE,
} from "@sps/shared-utils";

export const serverHost = API_SERVICE_URL;
export const clientHost = NEXT_PUBLIC_API_SERVICE_URL;
export const route = "/api/ecommerce/orders";
export const variants = ["hidden", "purchase-ai-chat", "default"];
export const types = ["cart", "history"];
export const statuses = [
  "new",
  "paying",
  "paid",
  "approving",
  "packaging",
  "delivering",
  "delivered",
  "expired",
  "requested_cancelation",
  "canceling",
  "canceled",
  "completed",
];
export const query = {};
export const options = {
  next: {
    revalidate: REVALIDATE,
  },
} as NextRequestOptions;
export type * from "./wallet-settlement";
