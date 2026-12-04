import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const moduleName = "sps_bg";
export const table = "transaction";

export const Table = pg.pgTable(
  "sps_bg_transaction",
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
    operationType: pg.text("operation_type", {
      enum: ["transfer", "exchange", "checkout", "refund", "payout", "deposit"],
    }),
    operationKey: pg.text("operation_key"),
    purpose: pg.text("purpose").notNull(),
    kind: pg
      .text("kind", {
        enum: ["reserve", "transfer", "allocation", "movement", "charge"],
      })
      .notNull(),
    state: pg
      .text("state", { enum: ["held", "released", "settled", "posted"] })
      .notNull(),
    amount: pg.numeric("amount", { precision: 44, scale: 18 }).notNull(),
    advanceAmount: pg
      .numeric("advance_amount", { precision: 44, scale: 18 })
      .default("0")
      .notNull(),
    workAmount: pg.numeric("work_amount", { precision: 44, scale: 18 }),
    providerAmount: pg.numeric("provider_amount", { precision: 44, scale: 18 }),
    chargeLabel: pg.text("charge_label"),
    providerConfirmation: pg.text("provider_confirmation"),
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
      sql`${t.amount} > 0 OR (${t.kind} = 'charge' AND ${t.amount} = 0)`,
    ),
    pg.check(
      "sps_bg_transaction_valid_kind",
      sql`(${t.kind} = 'reserve' AND ${t.state} IN ('held','released','settled')) OR (${t.kind} IN ('transfer', 'allocation', 'movement', 'charge') AND ${t.state} = 'posted')`,
    ),
  ],
);
