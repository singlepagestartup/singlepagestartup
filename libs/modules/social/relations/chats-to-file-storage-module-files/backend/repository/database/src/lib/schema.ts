import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "cs_to_fe_se_me_fs_d7x";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .uniqueIndex("sl_chat_cover_file")
      .on(row.chatId)
      .where(sql`${row.variant} = 'cover' AND ${row.deletedAt} IS NULL`),
  ],
);
