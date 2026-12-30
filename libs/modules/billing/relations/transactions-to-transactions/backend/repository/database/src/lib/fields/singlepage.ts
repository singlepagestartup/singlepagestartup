import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  variant: pg.text("variant").notNull().default("settlement"),
  allocatedAmount: pg.numeric("allocated_amount", { precision: 44, scale: 18 }),
  orderIndex: pg.integer("order_index"),
  createdAt: pg
    .timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: pg
    .timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  sourceTransactionId: pg
    .uuid("source_transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "cascade" }),
  targetTransactionId: pg
    .uuid("target_transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "restrict" }),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
