import * as pgCore from "drizzle-orm/pg-core";
import { Table as Funnel } from "@sps/crm/models/funnel/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database/src/lib/schema";

export const moduleName = "sps_ee";
export const table = "stores_to_crm_funnels";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    createdAt: pgCore
      .timestamp("created_at", { precision: 3 })
      .notNull()
      .defaultNow(),
    slug: pgCore.text("slug").notNull(),
    funnelId: pgCore
      .uuid("funnel_id")
      .notNull()
      .references(() => Funnel.id, { onDelete: "restrict" }),
    storeId: pgCore
      .uuid("store_id")
      .notNull()
      .references(() => Store.id, { onDelete: "restrict" }),
  },
  (t) => [
    pgCore.uniqueIndex("ee_store_funnel_owner").on(t.funnelId),
    pgCore.uniqueIndex("ee_store_funnel_slug").on(t.storeId, t.slug),
    pgCore.check(
      "ee_store_funnel_slug_format",
      sql`length(${t.slug}) <= 200 AND ${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND ${t.slug} <> 'new'`,
    ),
  ],
);
