import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
import { Table as WorkAttempt } from "@sps/agent/models/work-attempt/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";

export const moduleName = "sps_agent";
export const table = "work_attempt_transaction";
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
    workAttemptId: pg
      .uuid("work_attempt_id")
      .notNull()
      .references(() => WorkAttempt.id, { onDelete: "cascade" }),
    billingModuleTransactionId: pg
      .uuid("billing_module_transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "restrict" }),
    variant: pg
      .text("variant", { enum: ["reservation", "work", "expense"] })
      .notNull(),
  },
  (t) => [
    pg
      .uniqueIndex("sps_agent_work_transaction_role")
      .on(t.workAttemptId, t.variant),
    pg
      .uniqueIndex("sps_agent_transaction_attempt_role")
      .on(t.billingModuleTransactionId, t.variant),
    pg.check(
      "sps_agent_work_transaction_role_check",
      sql`${t.variant} in ('reservation','work','expense')`,
    ),
  ],
);
