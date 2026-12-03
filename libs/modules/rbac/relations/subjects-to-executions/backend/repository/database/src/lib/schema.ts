import * as pg from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database/src/lib/schema";
import { Table as Execution } from "@sps/rbac/models/execution/backend/repository/database/src/lib/schema";

export const moduleName = "sps_rc";
export const table = "subject_execution";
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
    subjectId: pg.uuid("subject_id").notNull(),
    variant: pg.text("variant").notNull().default("default"),
    origin: pg.boolean("origin").notNull().default(false),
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
