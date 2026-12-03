import * as pg from "drizzle-orm/pg-core";
import { Table as SubjectsToIdentitiesLink } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database/src/lib/schema";
import { Table as Store } from "@sps/ecommerce/models/store/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "identity_assignment_store";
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
  subjectsToIdentitiesId: pg
    .uuid("subjects_to_identities_id")
    .notNull()
    .references(() => SubjectsToIdentitiesLink.id, { onDelete: "cascade" }),
  ecommerceModuleStoreId: pg
    .uuid("ecommerce_module_store_id")
    .notNull()
    .references(() => Store.id, { onDelete: "cascade" }),
});
