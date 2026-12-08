import * as pg from "drizzle-orm/pg-core";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database/src/lib/schema";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "order_wallet";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    orderId: pg
      .uuid("order_id")
      .notNull()
      .references(() => Order.id, { onDelete: "cascade" }),
    billingModuleWalletId: pg
      .uuid("billing_module_wallet_id")
      .notNull()
      .references(() => Wallet.id, { onDelete: "cascade" }),
    variant: pg.text("variant").notNull().default("default"),
  },
  (t) => [
    pg.index("ee_order_wallets").on(t.orderId, t.variant),
    pg.index("ee_wallet_orders").on(t.billingModuleWalletId, t.variant),
  ],
);
