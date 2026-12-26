import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "ss_to_ee_me_ss_htr";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => [
    pgCore
      .uniqueIndex("rc_store_owner_unique")
      .on(table.ecommerceModuleStoreId)
      .where(sql`${table.variant} = 'owner' AND ${table.deletedAt} IS NULL`),
    pgCore
      .uniqueIndex("rc_store_assistant_subject")
      .on(table.subjectId)
      .where(
        sql`${table.variant} = 'assistant' AND ${table.deletedAt} IS NULL`,
      ),
  ],
);
