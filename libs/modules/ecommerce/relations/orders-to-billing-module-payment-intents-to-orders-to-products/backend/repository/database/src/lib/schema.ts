import * as pg from "drizzle-orm/pg-core";
import { Table as PaymentAllocation } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database/src/lib/schema";
import { Table as OrderLine } from "@sps/ecommerce/relations/orders-to-products/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "payment_order_line";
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
  orderIndex: pg.integer("order_index").notNull().default(0),
  variant: pg.text("variant").notNull().default("accepted"),
  orderPaymentAllocationId: pg
    .uuid("order_payment_allocation_id")
    .notNull()
    .references(() => PaymentAllocation.id, { onDelete: "cascade" }),
  orderLineId: pg
    .uuid("order_line_id")
    .notNull()
    .references(() => OrderLine.id, { onDelete: "restrict" }),
});
