import * as pgCore from "drizzle-orm/pg-core";
import type { IWalletPurchaseQuote } from "@sps/ecommerce/models/order/sdk/model/src/lib/wallet-settlement";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "order";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => [
    pgCore
      .uniqueIndex("sps_ee_order_subscription_next_period_unique")
      .on(table.subscriptionSourceOrderId, table.subscriptionSourceInvoiceId),
    pgCore
      .uniqueIndex("sps_ee_order_subscription_provider_invoice_unique")
      .on(table.subscriptionProviderInvoiceId),
  ],
);

export const WalletCheckout = pgTable("order_wallet_checkout", {
  id: pgCore.uuid("id").primaryKey(),
  actorId: pgCore.uuid("actor_id").notNull(),
  orderId: pgCore
    .uuid("order_id")
    .notNull()
    .references(() => Table.id, { onDelete: "cascade" }),
  terms: pgCore
    .jsonb("terms")
    .$type<Omit<IWalletPurchaseQuote, "id" | "actorId" | "orderId">>()
    .notNull(),
  receiptId: pgCore.uuid("receipt_id"),
});
