import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

export const moduleName = "sps_bg";
export const table = "currency_pair";
export const Table = pg.pgTable(
  "sps_bg_currency_pair",
  {
    id: pg.uuid("id").defaultRandom().primaryKey(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    baseCurrencyId: pg
      .uuid("base_currency_id")
      .notNull()
      .references(() => Currency.id, { onDelete: "cascade" }),
    quoteCurrencyId: pg
      .uuid("quote_currency_id")
      .notNull()
      .references(() => Currency.id, { onDelete: "cascade" }),
  },
  (t) => [
    pg.check(
      "sps_bg_currency_pair_distinct",
      sql`${t.baseCurrencyId} <> ${t.quoteCurrencyId}`,
    ),
    pg
      .uniqueIndex("sps_bg_currency_pair_unordered")
      .on(
        sql`least(${t.baseCurrencyId},${t.quoteCurrencyId})`,
        sql`greatest(${t.baseCurrencyId},${t.quoteCurrencyId})`,
      ),
  ],
);
