import * as pg from "drizzle-orm/pg-core";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database/src/lib/schema";
import { Table as WorkAttempt } from "@sps/rbac/models/work-attempt/backend/repository/database/src/lib/schema";
import { sql } from "drizzle-orm";

export const moduleName = "sps_rc";
export const table = "subject_work_attempt";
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
    subjectId: pg
      .uuid("subject_id")
      .notNull()
      .references(() => Subject.id, { onDelete: "restrict" }),
    variant: pg.text("variant", { enum: ["requester", "executor"] }).notNull(),
    origin: pg.boolean("origin").notNull().default(false),
  },
  (t) => [
    pg
      .uniqueIndex("rc_work_attempt_subject_role")
      .on(t.workAttemptId, t.subjectId, t.variant),
    pg
      .uniqueIndex("rc_work_attempt_origin_subject")
      .on(t.workAttemptId, t.variant)
      .where(sql`${t.origin}`),
    pg.index("rc_subject_work_attempts").on(t.subjectId, t.variant),
    pg.check(
      "rc_work_attempt_subject_role_check",
      sql`${t.variant} in ('requester','executor')`,
    ),
  ],
);
