import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_bg";
export const table = "transaction_settlement";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    variant: pg.text("variant").notNull().default("settlement"),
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
  },
  (t) => [
    pg.index("sps_bg_transaction_target").on(t.targetTransactionId),
    pg.index("sps_bg_transaction_source").on(t.sourceTransactionId),
  ],
);
