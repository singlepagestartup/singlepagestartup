import * as pg from "drizzle-orm/pg-core";
import { Table as OrdersToBillingModulePaymentIntentsLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database/src/lib/schema";
import { Table as StoresToBillingModuleWalletsLink } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "payment_wallet_assignment";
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
  orderIndex: pg.integer("order_index").notNull().default(0),
  variant: pg.text("variant").notNull().default("revenue"),
  orderPaymentAllocationId: pg
    .uuid("order_payment_allocation_id")
    .notNull()
    .references(() => OrdersToBillingModulePaymentIntentsLink.id, {
      onDelete: "cascade",
    }),
  storesToBillingModuleWalletsId: pg
    .uuid("stores_to_billing_module_wallets_id")
    .notNull()
    .references(() => StoresToBillingModuleWalletsLink.id, {
      onDelete: "restrict",
    }),
});
