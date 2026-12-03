import * as pg from "drizzle-orm/pg-core";
import { Table as Allocation } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database/src/lib/schema";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "payment_deposit_wallet";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg
    .timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: pg
    .timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  variant: pg.text("variant").notNull().default("deposit"),
  orderPaymentAllocationId: pg
    .uuid("order_payment_allocation_id")
    .notNull()
    .references(() => Allocation.id, { onDelete: "restrict" }),
  billingModuleWalletId: pg
    .uuid("billing_module_wallet_id")
    .notNull()
    .references(() => Wallet.id, { onDelete: "restrict" }),
});
