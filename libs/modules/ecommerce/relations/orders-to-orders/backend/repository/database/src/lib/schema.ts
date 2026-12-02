import * as pg from "drizzle-orm/pg-core";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";
export const moduleName = "sps_ee";
export const table = "order_checkout";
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
    orderId: pg
      .uuid("order_id")
      .notNull()
      .references(() => Order.id, { onDelete: "restrict" }),
  },
  (t) => [
    pg.index("sps_ee_order_checkout_source").on(t.orderId),
    pg.check(
      "sps_ee_checkout_distinct_orders",
      sql`${t.quoteId}<>${t.orderId}`,
    ),
  ],
);
