import * as pgCore from "drizzle-orm/pg-core";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database/src/lib/schema";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database/src/lib/schema";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore
    .timestamp("created_at", { precision: 3 })
    .notNull()
    .defaultNow(),
  variant: pgCore
    .text("variant", { enum: ["primary", "related"] })
    .default("primary")
    .notNull(),
  funnelId: pgCore
    .uuid("funnel_id")
    .notNull()
    .references(() => Funnel.id, { onDelete: "restrict" }),
  taskId: pgCore
    .uuid("task_id")
    .notNull()
    .references(() => Task.id, { onDelete: "restrict" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
