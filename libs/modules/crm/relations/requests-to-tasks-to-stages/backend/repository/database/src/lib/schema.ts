import * as pg from "drizzle-orm/pg-core";
import { Table as Request } from "@sps/crm/models/request/backend/repository/database/src/lib/schema";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "request_task_event";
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
  variant: pg.text("variant").notNull().default("cause"),
  requestId: pg
    .uuid("request_id")
    .notNull()
    .references(() => Request.id, { onDelete: "cascade" }),
  taskToStageId: pg
    .uuid("task_to_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
});
