import * as pg from "drizzle-orm/pg-core";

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
  executionId: pg.uuid("execution_id").notNull(),
  billingModuleTransactionId: pg
    .uuid("billing_module_transaction_id")
    .notNull(),
  variant: pg.text("variant").notNull().default("default"),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
