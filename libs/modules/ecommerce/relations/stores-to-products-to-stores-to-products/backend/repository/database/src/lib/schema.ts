import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as StoresToProducts } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";

export const moduleName = "sps_ee";
export const table = "ss_to_ps_to_ss_to_ps_d48";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
    updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
    variant: pgCore.text("variant").notNull().default("delivery"),
    orderIndex: pgCore.integer("order_index").notNull().default(0),
    className: pgCore.text("class_name"),
    sourceStoresToProductsId: pgCore.uuid("source_ss_to_ps_id").notNull(),
    targetStoresToProductsId: pgCore.uuid("target_ss_to_ps_id").notNull(),
    recurrence: pgCore
      .text("recurrence")
      .$type<"first" | "each">()
      .notNull()
      .default("first"),
  },
  (t) => [
    pgCore
      .foreignKey({
        name: "ee_stores_to_products_link_source_fk",
        columns: [t.sourceStoresToProductsId],
        foreignColumns: [StoresToProducts.id],
      })
      .onDelete("cascade"),
    pgCore
      .foreignKey({
        name: "ee_stores_to_products_link_target_fk",
        columns: [t.targetStoresToProductsId],
        foreignColumns: [StoresToProducts.id],
      })
      .onDelete("cascade"),
    pgCore.check(
      "different_stores_to_products",
      sql`${t.sourceStoresToProductsId} <> ${t.targetStoresToProductsId}`,
    ),
    pgCore.check(
      "stores_to_products_link_variant",
      sql`${t.variant} in ('delivery', 'add-on', 'fulfilled-by')`,
    ),
    pgCore.check(
      "stores_to_products_link_recurrence",
      sql`${t.recurrence} in ('first', 'each')`,
    ),
    pgCore
      .uniqueIndex("ee_stores_to_products_link_target")
      .on(t.sourceStoresToProductsId, t.variant, t.targetStoresToProductsId),
    pgCore
      .uniqueIndex("ee_stores_to_products_fulfiller")
      .on(t.sourceStoresToProductsId)
      .where(sql`${t.variant} = 'fulfilled-by'`),
  ],
);
