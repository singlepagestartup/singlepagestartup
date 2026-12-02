import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as WorkAttempt } from "@sps/rbac/models/work-attempt/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "work_attempt_task_stage";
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
    workAttemptId: pg
      .uuid("work_attempt_id")
      .notNull()
      .references(() => WorkAttempt.id, { onDelete: "cascade" }),
    crmModuleTaskStageEventId: pg
      .uuid("crm_task_stage_event_id")
      .references(() => TaskStage.id, { onDelete: "restrict" }),
    crmModuleTaskStageId: pg
      .uuid("crm_task_stage_id")
      .notNull()
      .references(() => TaskStage.id, { onDelete: "restrict" }),
  },
  (t) => [
    pg
      .uniqueIndex("rc_work_attempt_stage_pair")
      .on(t.workAttemptId, t.crmModuleTaskStageId),
    pg
      .uniqueIndex("rc_work_attempt_origin_stage")
      .on(t.workAttemptId)
      .where(sql`${t.crmModuleTaskStageEventId} is not null`),
    pg.index("rc_task_stage_work_attempts").on(t.crmModuleTaskStageId),
    pg.index("rc_task_stage_event_attempts").on(t.crmModuleTaskStageEventId),
  ],
);
