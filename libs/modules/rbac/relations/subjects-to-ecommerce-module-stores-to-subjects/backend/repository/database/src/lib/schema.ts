import * as pg from "drizzle-orm/pg-core";
import { Table as SubjectsToEcommerceModuleStoresLink } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/backend/repository/database/src/lib/schema";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "store_assistant_customer";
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
  variant: pg.text("variant").notNull().default("customer"),
  subjectsToEcommerceModuleStoresId: pg
    .uuid("subjects_to_ecommerce_module_stores_id")
    .notNull()
    .references(() => SubjectsToEcommerceModuleStoresLink.id, {
      onDelete: "cascade",
    }),
  subjectId: pg
    .uuid("subject_id")
    .notNull()
    .references(() => Subject.id, { onDelete: "cascade" }),
});
