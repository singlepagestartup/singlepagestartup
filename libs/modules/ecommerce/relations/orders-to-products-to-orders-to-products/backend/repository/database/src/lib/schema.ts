import * as pg from "drizzle-orm/pg-core";
import { Table as OrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "order_line_child";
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
  variant: pg.text("variant").notNull().default("child"),
  parentLineId: pg
    .uuid("parent_line_id")
    .notNull()
    .references(() => OrderLine.id, { onDelete: "cascade" }),
  childLineId: pg
    .uuid("child_line_id")
    .notNull()
    .references(() => OrderLine.id, { onDelete: "cascade" }),
});
