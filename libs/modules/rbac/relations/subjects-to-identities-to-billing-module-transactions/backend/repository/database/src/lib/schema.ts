import * as pg from "drizzle-orm/pg-core";
import { Table as SubjectsToIdentitiesLink } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database/src/lib/schema";
import { Table as Transaction } from "@sps/billing/models/transaction/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "identity_connection_transaction";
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
  variant: pg.text("variant").notNull().default("provider-connection"),
  subjectsToIdentitiesId: pg
    .uuid("subjects_to_identities_id")
    .notNull()
    .references(() => SubjectsToIdentitiesLink.id, { onDelete: "cascade" }),
  billingModuleTransactionId: pg
    .uuid("billing_module_transaction_id")
    .notNull()
    .references(() => Transaction.id, { onDelete: "cascade" }),
});
