import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "subject_to_social_chat";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .uniqueIndex("rc_social_chat_owner")
      .on(row.socialModuleChatId)
      .where(sql`${row.variant} = 'owner' AND ${row.deletedAt} IS NULL`),
    pgCore
      .uniqueIndex("rc_subject_social_chat_role")
      .on(row.subjectId, row.socialModuleChatId, row.variant)
      .where(sql`${row.deletedAt} IS NULL`),
  ],
);
