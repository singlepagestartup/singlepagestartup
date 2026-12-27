import * as pg from "drizzle-orm/pg-core";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";

export const fields = {
  id: pg.uuid("id").defaultRandom().primaryKey(),
  createdAt: pg.timestamp("created_at").defaultNow().notNull(),
  updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
  variant: pg.text("variant").default("default").notNull(),
  orderIndex: pg.integer("order_index").default(0).notNull(),
  className: pg.text("class_name"),
  orderId: pg
    .uuid("order_id")
    .notNull()
    .references(() => Order.id, { onDelete: "restrict" }),
  transactionId: pg
    .uuid("transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "restrict" }),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
