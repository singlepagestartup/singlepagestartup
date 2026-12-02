import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const moduleName = "sps_bg";
export const table = "transaction";

export interface ISettlementTerms {
  workAmount: string;
  providerAmount?: string;
}
export type IWalletOperationType =
  "transfer" | "exchange" | "checkout" | "refund" | "payout" | "deposit";
export interface IWalletMovement {
  fromWalletId: string;
  toWalletId: string;
  currencyId: string;
  amount: string;
  chargeId?: string;
}
export interface IWalletCharge {
  id: string;
  currencyId: string;
  amount: string;
  payerWalletId?: string;
  recipientWalletId?: string;
  providerConfirmation?: string;
}
export interface IWalletPosting {
  operationType: IWalletOperationType;
  operationKey: string;
  purpose: string;
  senderWalletId: string;
  recipientWalletId: string;
  currencyId: string;
  amount: string;
  movements: IWalletMovement[];
  charges: IWalletCharge[];
}
export interface IWalletPostingReceipt extends IWalletPosting {
  currencyPrecisions: Record<string, number>;
  totals: Array<{
    walletId: string;
    currencyId: string;
    debited: string;
    credited: string;
    net: string;
  }>;
}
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
    walletPosting: pg.jsonb("wallet_posting").$type<IWalletPostingReceipt>(),
    currencyId: pg.uuid("currency_id").notNull(),
    operationKey: pg.text("operation_key"),
    reservationId: pg.uuid("reservation_id"),
    purpose: pg.text("purpose").notNull(),
    kind: pg.text("kind", { enum: ["reserve", "transfer"] }).notNull(),
    state: pg
      .text("state", { enum: ["held", "released", "settled", "posted"] })
      .notNull(),
    amount: pg.numeric("amount", { precision: 44, scale: 18 }).notNull(),
    advanceAmount: pg
      .numeric("advance_amount", { precision: 44, scale: 18 })
      .default("0")
      .notNull(),
    providerWalletId: pg.uuid("provider_wallet_id"),
    fundingPrecision: pg.integer("funding_precision"),
    settlement: pg.jsonb("settlement").$type<ISettlementTerms>(),
  },
  (t) => [
    pg
      .uniqueIndex("sps_bg_external_credit_key")
      .on(t.operationKey)
      .where(sql`${t.operationType} = 'deposit'`),
    pg
      .uniqueIndex("sps_bg_wallet_posting_key")
      .on(
        sql`(${t.walletPosting}->>'senderWalletId')`,
        t.operationType,
        t.operationKey,
      )
      .where(sql`${t.operationType} IS NOT NULL`),
    pg.check(
      "sps_bg_wallet_posting_terms",
      sql`
      (${t.operationType} IS NULL AND ${t.walletPosting} IS NULL)
      OR (${t.operationType} IS NOT NULL AND ${t.operationKey} IS NOT NULL AND ${t.kind}='transfer' AND ${t.walletPosting} IS NOT NULL)`,
    ),
    pg.check(
      "sps_bg_advance_maximum",
      sql`${t.advanceAmount} >= 0 AND ${t.advanceAmount} <= ${t.amount}`,
    ),
    pg.index("sps_bg_wallet_settlement").on(t.reservationId),
    pg.check("sps_bg_transaction_amount_positive", sql`${t.amount} > 0`),
    pg.check(
      "sps_bg_transaction_valid_kind",
      sql`(${t.kind} = 'reserve' AND ${t.state} IN ('held','released','settled')) OR (${t.kind} = 'transfer' AND ${t.state} = 'posted')`,
    ),
  ],
);
