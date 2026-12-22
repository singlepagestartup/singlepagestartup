import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "chat_to_crm_task";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore.uniqueIndex("sl_chat_task_pair").on(row.chatId, row.crmModuleTaskId),
    pgCore.index("sl_task_chat_lookup").on(row.crmModuleTaskId),
  ],
);
