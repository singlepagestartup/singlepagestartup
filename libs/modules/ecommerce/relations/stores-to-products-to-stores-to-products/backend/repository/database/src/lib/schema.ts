import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as StoresToProducts } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "ss_to_ps_to_ss_to_ps_d48";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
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
      .where(sql`${t.variant} = 'fulfilled-by' AND ${t.deletedAt} IS NULL`),
  ],
);
