import * as pg from "drizzle-orm/pg-core";
import { Table as OrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "order_line_transaction";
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
  ordersToProductsId: pg
    .uuid("orders_to_products_id")
    .notNull()
    .references(() => OrderLine.id, { onDelete: "restrict" }),
  billingModuleTransactionId: pg
    .uuid("billing_module_transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "restrict" }),
});
