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
      "sps_bg_transaction_kind_state",
      sql`(${t.kind} = 'entry'
        AND ${t.state} IN ('planned','done','cancelled','recorded')
        AND ${t.eventAt} IS NOT NULL AND isfinite(${t.eventAt})
        AND ${t.eventDate} IS NOT NULL AND isfinite(${t.eventDate})
        AND ${t.direction} IS NOT NULL AND ${t.direction} IN ('income','expense')
        AND ${t.purpose} ~ '[^[:space:]]'
        AND ${t.amount} <> 'NaN'::numeric AND ${t.advanceAmount} = 0
        AND ${t.operationKey} IS NULL AND ${t.operationType} IS NULL
        AND ${t.workAmount} IS NULL AND ${t.providerAmount} IS NULL
        AND ${t.chargeLabel} IS NULL AND ${t.provider} IS NULL
        AND ${t.providerInvoicePaymentId} IS NULL AND ${t.providerChargeId} IS NULL
        AND ${t.providerBalanceTransactionId} IS NULL AND ${t.providerConfirmation} IS NULL)
        OR (${t.eventAt} IS NULL AND ${t.eventDate} IS NULL AND ${t.direction} IS NULL AND ((${t.kind} = 'reserve' AND ${t.state} IN ('held','released','settled')) OR (${t.kind} IN ('transfer', 'allocation', 'movement', 'charge', 'payment', 'payment-application') AND ${t.state} = 'posted')))`,
    ),
  ],
);
