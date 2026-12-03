import * as pg from "drizzle-orm/pg-core";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database";

export const moduleName = "sps_cm";
export const table = "task_transaction";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    id: pg.uuid("id").primaryKey().defaultRandom(),
    variant: pg.text("variant").notNull().default("work"),
    transactionId: pg
      .uuid("transaction_id")
      .notNull()
      .references(() => Transaction.id, { onDelete: "cascade" }),
    createdAt: pg
      .timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: pg
      .timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Keep the task reference on historical receipts, including after a task is archived.
    taskId: pg
      .uuid("task_id")
      .notNull()
      .references(() => Task.id, { onDelete: "restrict" }),
    stageId: pg.text("stage_id"),
    budget: pg.numeric("budget", { precision: 44, scale: 18 }),
    runBudget: pg.numeric("run_budget", { precision: 44, scale: 18 }),
  },
  (t) => [
    pg.index("cm_transaction_task_budget").on(t.taskId, t.stageId),
    pg.index("cm_task_transaction").on(t.transactionId),
  ],
);
