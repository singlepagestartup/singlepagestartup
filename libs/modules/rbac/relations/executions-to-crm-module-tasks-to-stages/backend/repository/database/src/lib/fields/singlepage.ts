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
  variant: pg.text("variant").notNull().default("stage"),
  executionId: pg.uuid("execution_id").notNull(),
  crmModuleTaskStageId: pg.uuid("crm_task_stage_id").notNull(),
  appliedRevision: pg.integer("applied_revision"),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
