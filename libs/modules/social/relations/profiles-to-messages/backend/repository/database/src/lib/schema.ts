import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "ps_to_ms_b03";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore
      .uniqueIndex("sl_profile_message_read_unique")
      .on(row.profileId, row.messageId)
      .where(sql`${row.variant} = 'read'`),
    pgCore.check(
      "sl_profile_message_read_variant",
      sql`${row.isRead} = (${row.variant} = 'read')`,
    ),
  ],
);
