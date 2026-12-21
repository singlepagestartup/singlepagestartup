import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "ps_to_ke_me_ss_gch";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    pairUnique: pgCore
      .unique("sl_profile_source_unique")
      .on(table.profileId, table.knowledgeModuleSourceId),
  }),
);
