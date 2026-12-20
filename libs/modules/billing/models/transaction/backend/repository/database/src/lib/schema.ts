import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "transaction";

export const Table = pg.pgTable(
  "sps_bg_transaction",
  {
    ...fields,
  },
  (t) => [
    pg
      .index("sps_bg_external_credit_key")
      .on(t.operationKey)
      .where(sql`${t.operationType} = 'deposit'`),
    pg
      .index("sps_bg_wallet_posting_key")
      .on(t.operationType, t.operationKey)
      .where(sql`${t.operationType} IS NOT NULL`),
    pg
      .index("sps_bg_payment_confirmation")
      .on(t.provider, t.providerConfirmation)
      .where(sql`${t.kind} = 'payment'`),
    pg.check(
      "sps_bg_wallet_posting_terms",
      sql`${t.operationType} IS NULL OR (${t.operationKey} IS NOT NULL AND ${t.kind} = 'transfer')`,
    ),
    pg.check(
      "sps_bg_advance_maximum",
      sql`${t.advanceAmount} >= 0 AND ${t.advanceAmount} <= ${t.amount}`,
    ),
    pg.check(
      "sps_bg_transaction_amount_positive",
      sql`${t.amount} > 0 OR (${t.kind} IN ('charge','payment') AND ${t.amount} = 0)`,
    ),
    pg.check(
      "sps_bg_transaction_valid_kind",
      sql`(${t.kind} = 'reserve' AND ${t.state} IN ('held','released','settled')) OR (${t.kind} IN ('transfer', 'allocation', 'movement', 'charge', 'payment', 'payment-application') AND ${t.state} = 'posted')`,
    ),
  ],
);
