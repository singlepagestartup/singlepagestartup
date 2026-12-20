import * as pg from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "subject_execution";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg
      .foreignKey({
        name: "rc_subject_execution_execution_fk",
        columns: [t.executionId],
        foreignColumns: [Execution.id],
      })
      .onDelete("cascade"),
    pg
      .foreignKey({
        name: "rc_subject_execution_subject_fk",
        columns: [t.subjectId],
        foreignColumns: [Subject.id],
      })
      .onDelete("restrict"),
    pg.index("rc_execution_subject_roles").on(t.executionId, t.variant),
    pg.index("rc_subject_executions").on(t.subjectId, t.variant),
  ],
);
