import * as pg from "drizzle-orm/pg-core";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  variant: pg
    .text("variant", { enum: ["denomination"] })
    .notNull()
    .default("denomination"),
  createdAt: pg
    .timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: pg
    .timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  transactionId: pg
    .uuid("transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "cascade" }),
  currencyId: pg
    .uuid("currency_id")
    .notNull()
    .references(() => Currency.id, { onDelete: "restrict" }),
  precision: pg.integer("precision"),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
