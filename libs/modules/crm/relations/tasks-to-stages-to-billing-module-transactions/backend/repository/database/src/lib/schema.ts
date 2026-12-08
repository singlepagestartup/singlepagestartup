import * as pg from "drizzle-orm/pg-core";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";
import { Table as Event } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "task_stage_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    variant: pg.text("variant").notNull().default("work"),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    taskToStageId: pg
      .uuid("task_to_stage_id")
      .notNull()
      .references(() => Event.id, { onDelete: "restrict" }),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "cascade" }),
    budget: pg.numeric("budget", { precision: 44, scale: 18 }),
    runBudget: pg.numeric("run_budget", { precision: 44, scale: 18 }),
  },
  (t) => [
    pg.index("cm_transaction_for_task_event").on(t.taskToStageId),
    pg.index("cm_task_stage_transaction").on(t.transactionId),
  ],
);
