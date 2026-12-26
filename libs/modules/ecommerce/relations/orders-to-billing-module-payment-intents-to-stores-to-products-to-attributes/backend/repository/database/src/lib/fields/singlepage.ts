import * as pg from "drizzle-orm/pg-core";
import { Table as OrdersToBillingModulePaymentIntentsLink } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/repository/database/src/lib/schema";
import { Table as StoresToProductsToAttributesLink } from "@sps/ecommerce/relations/stores-to-products-to-attributes/backend/repository/database/src/lib/schema";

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
  variant: pg.text("variant").notNull().default("bank-tariff"),
  orderPaymentAllocationId: pg
    .uuid("order_payment_allocation_id")
    .notNull()
    .references(() => OrdersToBillingModulePaymentIntentsLink.id, {
      onDelete: "cascade",
    }),
  storesToProductsToAttributesId: pg
    .uuid("stores_to_products_to_attributes_id")
    .notNull()
    .references(() => StoresToProductsToAttributesLink.id, {
      onDelete: "restrict",
    }),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
