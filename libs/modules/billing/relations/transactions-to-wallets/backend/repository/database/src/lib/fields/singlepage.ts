import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";

export const fields = {
  id: pg.uuid("id").defaultRandom().primaryKey(),
  createdAt: pg.timestamp("created_at").defaultNow().notNull(),
  updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
  variant: pg.text("variant").notNull().default("sender"),
  transactionId: pg
    .uuid("transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "cascade" }),
  walletId: pg
    .uuid("wallet_id")
    .notNull()
    .references(() => Wallet.id),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
