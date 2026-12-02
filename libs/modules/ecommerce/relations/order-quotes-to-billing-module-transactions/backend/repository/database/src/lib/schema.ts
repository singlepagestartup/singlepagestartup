import * as pg from "drizzle-orm/pg-core";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
export const moduleName = "sps_ee";
export const table = "order_quote_transaction";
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
    quoteId: pg
      .uuid("quote_id")
      .notNull()
      .unique()
      .references(() => Order.id, { onDelete: "restrict" }),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "restrict" }),
  },
  (t) => [
    pg.index("sps_ee_order_quote_transaction_source").on(t.transactionId),
  ],
);
