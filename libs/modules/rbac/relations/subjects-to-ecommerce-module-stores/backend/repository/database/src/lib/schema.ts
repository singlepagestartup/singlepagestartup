import * as pgCore from "drizzle-orm/pg-core";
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
      .index("rc_store_subjects")
      .on(table.ecommerceModuleStoreId, table.variant),
    pgCore.index("rc_subject_stores").on(table.subjectId, table.variant),
  ],
);
