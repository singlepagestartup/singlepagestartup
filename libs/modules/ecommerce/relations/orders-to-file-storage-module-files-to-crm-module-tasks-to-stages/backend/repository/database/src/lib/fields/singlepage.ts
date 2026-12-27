import * as pg from "drizzle-orm/pg-core";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as OrdersToFileStorageModuleFilesLink } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/backend/repository/database/src/lib/schema";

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
  variant: pg.text("variant").notNull().default("evidence"),
  taskStageId: pg
    .uuid("task_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
  orderFileId: pg
    .uuid("order_file_id")
    .notNull()
    .references(() => OrdersToFileStorageModuleFilesLink.id, {
      onDelete: "restrict",
    }),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
