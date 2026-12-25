import * as pg from "drizzle-orm/pg-core";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database/src/lib/schema";

export const fields = {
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
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
