import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";

export const moduleName = "sps_rc";
export const table = "execution_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    executionId: pg.uuid("execution_id").notNull(),
    billingModuleTransactionId: pg
      .uuid("billing_module_transaction_id")
      .notNull(),
    variant: pg.text("variant", { enum: ["reservation", "payout"] }).notNull(),
  },
  (t) => [
    pg
      .foreignKey({
        name: "rc_execution_transaction_execution_fk",
        columns: [t.executionId],
        foreignColumns: [Execution.id],
      })
      .onDelete("cascade"),
    pg
      .foreignKey({
        name: "rc_execution_transaction_billing_fk",
        columns: [t.billingModuleTransactionId],
        foreignColumns: [Transaction.id],
      })
      .onDelete("restrict"),
    pg
      .uniqueIndex("rc_execution_transaction_role")
      .on(t.executionId, t.variant),
    pg
      .uniqueIndex("rc_transaction_execution_role")
      .on(t.billingModuleTransactionId, t.variant),
    pg.check(
      "rc_execution_transaction_role_check",
      sql`${t.variant} in ('reservation','payout')`,
    ),
  ],
);
