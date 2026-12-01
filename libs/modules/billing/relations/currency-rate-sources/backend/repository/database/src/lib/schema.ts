import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as Currency } from "@sps/billing/models/currency/backend/repository/database";
import { Table as Pair } from "@sps/billing/relations/currency-pairs/backend/repository/database";
export const moduleName = "sps_bg";
export const table = "currency_rate_source";
export const Table = pg.pgTable(
  "sps_bg_currency_rate_source",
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
    pairId: pg
      .uuid("pair_id")
      .notNull()
      .references(() => Pair.id, { onDelete: "cascade" }),
    provider: pg.text("provider").notNull(),
    enabled: pg.boolean("enabled").default(false).notNull(),
    intervalSeconds: pg.integer("interval_seconds").default(86400).notNull(),
    through: pg.timestamp("through", { withTimezone: true, precision: 3 }),
    pendingThrough: pg.timestamp("pending_through", {
      withTimezone: true,
      precision: 3,
    }),
  },
  (t) => [
    pg.check("sps_bg_rate_source_interval", sql`${t.intervalSeconds} >= 60`),
    pg.check(
      "sps_bg_rate_source_direction",
      sql`${t.baseCurrencyId} <> ${t.quoteCurrencyId}`,
    ),
    pg
      .uniqueIndex("sps_bg_rate_source_key")
      .on(t.baseCurrencyId, t.quoteCurrencyId, t.provider),
    pg.index("sps_bg_rate_source_pair").on(t.pairId),
    pg
      .index("sps_bg_rate_source_schedule")
      .on(t.through)
      .where(sql`${t.enabled}`),
  ],
);
