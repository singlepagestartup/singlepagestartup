import * as pg from "drizzle-orm/pg-core";
import { Table as PaymentAllocation } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database/src/lib/schema";
import { Table as Offer } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "payment_order_offer";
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
  offerId: pg
    .uuid("offer_id")
    .notNull()
    .references(() => Offer.id, { onDelete: "restrict" }),
});
