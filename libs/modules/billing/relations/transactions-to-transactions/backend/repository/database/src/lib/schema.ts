import { sql } from "drizzle-orm";
import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "transaction_settlement";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.check(
      "sps_bg_fulfilment_amount",
      sql`
     (${t.variant} <> 'fulfilment' AND ${t.allocatedAmount} IS NULL OR
      ${t.variant} = 'fulfilment' AND ${t.allocatedAmount} IS NOT NULL
       AND ${t.allocatedAmount} > 0 AND ${t.allocatedAmount} <> 'NaN'::numeric)
      AND (${t.variant} NOT IN ('fulfilment','origin') OR ${t.sourceTransactionId} <> ${t.targetTransactionId})`,
    ),
    pg.index("sps_bg_transaction_target").on(t.targetTransactionId),
    pg.index("sps_bg_transaction_source").on(t.sourceTransactionId),
  ],
);
