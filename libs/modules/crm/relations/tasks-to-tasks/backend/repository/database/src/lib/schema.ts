import * as pg from "drizzle-orm/pg-core";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "task_to_task";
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
  variant: pg.text("variant").notNull().default("consultation"),
  taskId: pg
    .uuid("task_id")
    .notNull()
    .references(() => Task.id, { onDelete: "cascade" }),
  relatedTaskId: pg
    .uuid("related_task_id")
    .notNull()
    .references(() => Task.id, { onDelete: "cascade" }),
});
