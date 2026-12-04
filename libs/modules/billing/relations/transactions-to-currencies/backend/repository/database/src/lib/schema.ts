import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_bg";
export const table = "transaction_currency";

export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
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
  },
  (t) => [
    pg.index("sps_bg_transaction_currency_transaction").on(t.transactionId),
    pg.index("sps_bg_transaction_currency_currency").on(t.currencyId),
    pg.check(
      "sps_bg_transaction_currency_precision",
      sql`${t.precision} BETWEEN 0 AND 18`,
    ),
  ],
);
