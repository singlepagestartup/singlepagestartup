import { isNull } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "thread_to_crm_task";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .uniqueIndex("sl_thread_task_owner")
      .on(row.threadId)
      .where(isNull(row.deletedAt)),
    pgCore.index("sl_task_thread_lookup").on(row.crmModuleTaskId),
  ],
);
