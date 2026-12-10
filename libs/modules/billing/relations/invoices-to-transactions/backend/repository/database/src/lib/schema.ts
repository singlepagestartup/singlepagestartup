import * as pg from "drizzle-orm/pg-core";
import { Table as Invoice } from "@sps/billing/models/invoice/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_bg";
export const table = "invoice_transaction";

export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    variant: pg
      .text("variant", {
        enum: ["payment", "wallet-deposit", "provider-payment"],
      })
      .notNull()
      .default("payment"),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "cascade" }),
    invoiceId: pg
      .uuid("invoice_id")
      .notNull()
      .references(() => Invoice.id, { onDelete: "cascade" }),
    orderIndex: pg.integer("order_index").notNull().default(0),
  },
  (t) => [
    pg.index("sps_bg_invoice_transaction_transaction").on(t.transactionId),
    pg.index("sps_bg_invoice_transaction_invoice").on(t.invoiceId),
  ],
);
