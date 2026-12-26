import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "subject_to_crm_task";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .uniqueIndex("rc_task_subject_role")
      .on(row.crmModuleTaskId, row.variant)
      .where(
        sql`${row.variant} in ('customer', 'opened-by', 'active') AND ${row.deletedAt} IS NULL`,
      ),
    pgCore
      .uniqueIndex("rc_task_participant")
      .on(row.crmModuleTaskId, row.subjectId)
      .where(
        sql`${row.variant} in ('default', 'active') AND ${row.deletedAt} IS NULL`,
      ),
    pgCore.index("rc_subject_tasks").on(row.subjectId, row.variant),
  ],
);
