import * as pg from "drizzle-orm/pg-core";

export const fields = {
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
  eventAt: pg.timestamp("event_at", { withTimezone: true, precision: 3 }),
  eventDate: pg.date("event_date", { mode: "string" }),
  direction: pg.text("direction", { enum: ["income", "expense"] }),
  purpose: pg.text("purpose").notNull(),
  kind: pg
    .text("kind", {
      enum: [
        "entry",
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
    .text("state", {
      enum: [
        "held",
        "released",
        "settled",
        "posted",
        "planned",
        "done",
        "cancelled",
        "recorded",
      ],
    })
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
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
