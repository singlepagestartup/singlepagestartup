import * as pg from "drizzle-orm/pg-core";
import { Table as Message } from "@sps/social/models/message/backend/repository/database/src/lib/schema";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";

export const moduleName = "sps_sl";
export const table = "message_task_stage";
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
  variant: pg.text("variant").notNull().default("source"),
  messageId: pg
    .uuid("message_id")
    .notNull()
    .references(() => Message.id, { onDelete: "cascade" }),
  crmModuleTaskStageId: pg
    .uuid("crm_module_task_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
});
