import * as pg from "drizzle-orm/pg-core";
import { Table as StoreWalletAssignment } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database/src/lib/schema";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "store_wallet_currency";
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
  variant: pg.text("variant").notNull().default("default"),
  storesToBillingModuleWalletsId: pg
    .uuid("stores_to_billing_module_wallets_id")
    .notNull()
    .references(() => StoreWalletAssignment.id, { onDelete: "cascade" }),
  billingModuleCurrencyId: pg
    .uuid("billing_module_currency_id")
    .notNull()
    .references(() => Currency.id, { onDelete: "restrict" }),
});
