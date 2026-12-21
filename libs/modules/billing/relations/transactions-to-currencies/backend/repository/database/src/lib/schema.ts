import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "transaction_currency";

export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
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
