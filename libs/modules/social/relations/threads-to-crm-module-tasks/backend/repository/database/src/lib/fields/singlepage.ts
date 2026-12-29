import * as pgCore from "drizzle-orm/pg-core";
import { Table as Thread } from "@sps/social/models/thread/backend/repository/database";
import { Table as CrmModuleTask } from "@sps/crm/models/task/backend/repository/database";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  threadId: pgCore
    .uuid("thread_id")
    .notNull()
    .references(() => Thread.id, { onDelete: "cascade" }),
  crmModuleTaskId: pgCore
    .uuid("crm_task_id")
    .notNull()
    .references(() => CrmModuleTask.id, { onDelete: "cascade" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
