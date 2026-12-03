import * as pg from "drizzle-orm/pg-core";
import { Table as StoresToBillingModuleWalletsLink } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "store_wallet_transaction";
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
  variant: pg.text("variant").notNull().default("work-funding"),
  storesToBillingModuleWalletsId: pg
    .uuid("stores_to_billing_module_wallets_id")
    .notNull()
    .references(() => StoresToBillingModuleWalletsLink.id, {
      onDelete: "cascade",
    }),
  billingModuleTransactionId: pg
    .uuid("billing_module_transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "cascade" }),
});
