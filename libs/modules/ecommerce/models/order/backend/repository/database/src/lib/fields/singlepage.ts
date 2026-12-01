import * as pgCore from "drizzle-orm/pg-core";

import type { IBankQuote } from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/bank";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model/src/lib/wallet-settlement";
import type { IOrderWork } from "@sps/ecommerce/models/order/sdk/model/src/lib/work";

export const fields = {
  bankQuote: pgCore.jsonb("bank_quote").$type<Omit<IBankQuote, "id">>(),
  walletCheckout: pgCore
    .jsonb("wallet_checkout")
    .$type<Omit<IWalletPurchaseQuote, "id" | "orderId">>(),
  checkoutOrderId: pgCore.uuid("checkout_order_id"),
  walletReceiptId: pgCore.uuid("wallet_receipt_id"),
  fulfillmentWork: pgCore.jsonb("fulfillment_work").$type<IOrderWork>(),
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  status: pgCore.text("status").notNull().default("new"),
  type: pgCore.text("type").notNull().default("cart"),
  receipt: pgCore.text("receipt").notNull().default(""),
  comment: pgCore.text("comment"),
  subscriptionPeriodStartsAt: pgCore.timestamp("subscription_period_starts_at"),
  subscriptionPeriodEndsAt: pgCore.timestamp("subscription_period_ends_at"),
  subscriptionPeriodInvoiceId: pgCore.uuid("subscription_period_invoice_id"),
  subscriptionRevokedAt: pgCore.timestamp("subscription_revoked_at"),
  paymentFailureCanceledAt: pgCore.timestamp("payment_failure_canceled_at"),
  subscriptionSourceOrderId: pgCore.uuid("subscription_source_order_id"),
  subscriptionSourceInvoiceId: pgCore.uuid("subscription_source_invoice_id"),
  subscriptionSourceInterval: pgCore.text("subscription_source_interval"),
  subscriptionScheduledStartsAt: pgCore.timestamp(
    "subscription_scheduled_starts_at",
  ),
  subscriptionScheduledEndsAt: pgCore.timestamp(
    "subscription_scheduled_ends_at",
  ),
  subscriptionProviderInvoiceId: pgCore.text(
    "subscription_provider_invoice_id",
  ),
};
