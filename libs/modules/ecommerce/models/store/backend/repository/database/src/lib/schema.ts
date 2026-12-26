import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "store";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore
      .uniqueIndex("ee_store_one_primary")
      .on(t.variant)
      .where(sql`${t.variant} = 'primary' AND ${t.deletedAt} IS NULL`),
  ],
);
