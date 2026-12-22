import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "ss_to_ke_me_sources";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    pairUnique: pgCore
      .unique("sl_skill_source_unique")
      .on(table.skillId, table.knowledgeModuleSourceId),
  }),
);
