import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";

export const moduleName = "sps_bg";
export const table = "currency_rate";

export const Table = pg.pgTable(
  "sps_bg_currency_rate",
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    variant: pg.text("variant").default("default").notNull(),
    baseCurrencyId: pg
      .uuid("base_currency_id")
      .notNull()
      .references(() => Currency.id),
    quoteCurrencyId: pg
      .uuid("quote_currency_id")
      .notNull()
      .references(() => Currency.id),
    provider: pg.text("provider").notNull(),
    observedAt: pg
      .timestamp("observed_at", { withTimezone: true, precision: 3 })
      .notNull(),
    rate: pg.numeric("rate").notNull(),
  },
  (t) => [
    pg
      .uniqueIndex("sps_bg_currency_rate_observation")
      .on(t.baseCurrencyId, t.quoteCurrencyId, t.provider, t.observedAt),
    pg.check(
      "sps_bg_currency_rate_pair",
      sql`${t.baseCurrencyId} <> ${t.quoteCurrencyId}`,
    ),
    pg.check(
      "sps_bg_currency_rate_positive",
      sql`${t.rate} > 0 AND ${t.rate} < 'Infinity'::numeric`,
    ),
  ],
);
