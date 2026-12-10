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
        enum: [
          "reserve",
          "transfer",
          "allocation",
          "movement",
          "charge",
          "payment",
          "payment-application",
        ],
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
    provider: pg.text("provider"),
    providerInvoicePaymentId: pg.text("provider_invoice_payment_id"),
    providerChargeId: pg.text("provider_charge_id"),
    providerBalanceTransactionId: pg.text("provider_balance_transaction_id"),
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
