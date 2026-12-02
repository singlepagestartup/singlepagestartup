import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "execution_task_stage";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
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
    crmModuleTaskStageEventId: pg.uuid("crm_task_stage_event_id"),
    crmModuleTaskStageId: pg.uuid("crm_task_stage_id").notNull(),
  },
  (t) => [
    pg
      .foreignKey({
        name: "rc_execution_task_stage_execution_fk",
        columns: [t.executionId],
        foreignColumns: [Execution.id],
      })
      .onDelete("cascade"),
    pg
      .foreignKey({
        name: "rc_execution_task_stage_event_fk",
        columns: [t.crmModuleTaskStageEventId],
        foreignColumns: [TaskStage.id],
      })
      .onDelete("restrict"),
    pg
      .foreignKey({
        name: "rc_execution_task_stage_stage_fk",
        columns: [t.crmModuleTaskStageId],
        foreignColumns: [TaskStage.id],
      })
      .onDelete("restrict"),
    pg
      .uniqueIndex("rc_execution_stage_pair")
      .on(t.executionId, t.crmModuleTaskStageId),
    pg
      .uniqueIndex("rc_execution_origin_stage")
      .on(t.executionId)
      .where(sql`${t.crmModuleTaskStageEventId} is not null`),
    pg.index("rc_task_stage_executions").on(t.crmModuleTaskStageId),
    pg.index("rc_task_stage_event_executions").on(t.crmModuleTaskStageEventId),
  ],
);
