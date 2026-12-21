import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ke";
export const table = "ss_to_fe_se_me_fs_t40";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    pairUnique: pgCore
      .unique("sps_ke_source_file_unique")
      .on(table.sourceId, table.fileStorageModuleFileId),
  }),
);
