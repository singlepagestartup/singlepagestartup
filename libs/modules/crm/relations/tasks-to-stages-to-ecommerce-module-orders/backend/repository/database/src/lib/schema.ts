import * as pg from "drizzle-orm/pg-core";
import { Table as TasksToStagesLink } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database/src/lib/schema";

export const moduleName = "sps_cm";
export const table = "task_event_order";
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
  variant: pg.text("variant").notNull().default("order"),
  taskToStageId: pg
    .uuid("task_to_stage_id")
    .notNull()
    .references(() => TasksToStagesLink.id, { onDelete: "cascade" }),
  ecommerceModuleOrderId: pg
    .uuid("ecommerce_module_order_id")
    .notNull()
    .references(() => Order.id, { onDelete: "cascade" }),
});
