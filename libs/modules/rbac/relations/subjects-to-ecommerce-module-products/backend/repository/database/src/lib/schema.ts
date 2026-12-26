import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "ss_to_ee_me_ps_whq";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => [
    pgCore
      .uniqueIndex("rc_product_owner_unique")
      .on(table.ecommerceModuleProductId)
      .where(sql`${table.variant} = 'owner' AND ${table.deletedAt} IS NULL`),
  ],
);
