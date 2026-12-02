import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";

export const moduleName = "sps_bg";
export const table = "transaction_settlement";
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
    settlementTransactionId: pg
      .uuid("settlement_transaction_id")
      .notNull()
      .unique()
      .references(() => Transaction.id, { onDelete: "cascade" }),
    reservationTransactionId: pg
      .uuid("reservation_transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "restrict" }),
  },
  (t) => [
    pg.index("sps_bg_transaction_reservation").on(t.reservationTransactionId),
    pg.check(
      "sps_bg_distinct_settlement",
      sql`${t.settlementTransactionId}<>${t.reservationTransactionId}`,
    ),
  ],
);
