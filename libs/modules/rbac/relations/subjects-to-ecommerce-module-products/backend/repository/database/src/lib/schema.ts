import * as pgCore from "drizzle-orm/pg-core";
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
      .index("rc_product_subjects")
      .on(table.ecommerceModuleProductId, table.variant),
  ],
);
