import * as pg from "drizzle-orm/pg-core";
import { Table as TaskStage } from "@sps/crm/relations/tasks-to-stages/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "execution_task_stage";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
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
        name: "rc_execution_task_stage_stage_fk",
        columns: [t.crmModuleTaskStageId],
        foreignColumns: [TaskStage.id],
      })
      .onDelete("restrict"),
    pg.index("rc_execution_stages").on(t.executionId),
    pg.index("rc_task_stage_executions").on(t.crmModuleTaskStageId),
  ],
);
