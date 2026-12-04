import * as pg from "drizzle-orm/pg-core";
import { Table as ProfilesToKnowledgeModuleSourcesLink } from "@sps/social/relations/profiles-to-knowledge-module-sources/backend/repository/database/src/lib/schema";
import { Table as StoresToProductsLink } from "@sps/ecommerce/relations/stores-to-products/backend/repository/database/src/lib/schema";

export const moduleName = "sps_sl";
export const table = "source_scope_offer";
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
  variant: pg.text("variant").notNull().default("scope"),
  profilesToKnowledgeModuleSourcesId: pg
    .uuid("profiles_to_knowledge_module_sources_id")
    .notNull()
    .references(() => ProfilesToKnowledgeModuleSourcesLink.id, {
      onDelete: "cascade",
    }),
  storesToProductsId: pg
    .uuid("stores_to_products_id")
    .notNull()
    .references(() => StoresToProductsLink.id, { onDelete: "restrict" }),
});
