import * as pg from "drizzle-orm/pg-core";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "task_event_wallet";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg
    .timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: pg
    .timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  variant: pg.text("variant").notNull().default("budget-payer"),
  taskToStageId: pg
    .uuid("task_to_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
  billingModuleWalletId: pg
    .uuid("billing_module_wallet_id")
    .notNull()
    .references(() => Wallet.id, { onDelete: "cascade" }),
});
