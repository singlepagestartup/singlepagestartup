import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";

export const moduleName = "sps_bg";
export const table = "wallet";

export const Table = pg.pgTable(
  "sps_bg_wallet",
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    createdAt: pg.timestamp("created_at").defaultNow().notNull(),
    updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
    variant: pg.text("variant").default("default").notNull(),
    currencyMode: pg.text("currency_mode", { enum: ["single", "multi"] }),
    allowedCurrencyIds: pg.uuid("allowed_currency_ids").array(),
  },
  (t) => [
    pg.check(
      "sps_bg_wallet_currency_policy",
      sql`
    (${t.currencyMode} IS NULL AND ${t.allowedCurrencyIds} IS NULL) OR
    (${t.currencyMode} IS NOT NULL AND ${t.allowedCurrencyIds} IS NOT NULL AND
      ((${t.currencyMode} = 'single' AND cardinality(${t.allowedCurrencyIds}) = 1) OR
       (${t.currencyMode} = 'multi' AND cardinality(${t.allowedCurrencyIds}) >= 1)))
  `,
    ),
  ],
);
