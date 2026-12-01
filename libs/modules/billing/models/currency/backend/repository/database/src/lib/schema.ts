import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "currency";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.check(
      "sps_bg_currency_precision",
      sql`${t.minorUnitDigits} BETWEEN 0 AND 18`,
    ),
    pgCore.check(
      "sps_bg_currency_rate_interval",
      sql`${t.rateFetchIntervalSeconds} >= 60`,
    ),
    pgCore.check(
      "sps_bg_currency_rate_settings",
      sql`NOT ${t.rateFetchEnabled}
    OR (${t.rateQuoteCurrencyId} IS NOT NULL AND ${t.rateProvider} IS NOT NULL)`,
    ),
    pgCore.check(
      "sps_bg_currency_rate_quote",
      sql`${t.rateQuoteCurrencyId} <> ${t.id}`,
    ),
    pgCore.check(
      "sps_bg_currency_rate_provider",
      sql`length(trim(${t.rateProvider})) BETWEEN 1 AND 100`,
    ),
  ],
);
