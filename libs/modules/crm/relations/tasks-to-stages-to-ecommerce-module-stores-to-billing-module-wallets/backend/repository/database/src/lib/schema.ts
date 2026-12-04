import * as pg from "drizzle-orm/pg-core";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as StoresToBillingModuleWalletsLink } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "task_event_store_wallet";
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
  variant: pg.text("variant").notNull().default("budget-revenue"),
  taskToStageId: pg
    .uuid("task_to_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
  storesToBillingModuleWalletsId: pg
    .uuid("stores_to_billing_module_wallets_id")
    .notNull()
    .references(() => StoresToBillingModuleWalletsLink.id, {
      onDelete: "cascade",
    }),
});
