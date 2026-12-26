import * as pgCore from "drizzle-orm/pg-core";
import { Table as Task } from "@sps/crm/models/task/backend/repository/database/src/lib/schema";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database/src/lib/schema";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore
    .timestamp("created_at", { precision: 3 })
    .notNull()
    .defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  taskId: pgCore
    .uuid("task_id")
    .notNull()
    .references(() => Task.id, { onDelete: "restrict" }),
  offerId: pgCore
    .uuid("offer_id")
    .notNull()
    .references(() => Offer.id, { onDelete: "cascade" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
