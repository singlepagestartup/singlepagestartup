import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ke";
export const table = "ss_to_cs_rae";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    pairUnique: pgCore.unique("sps_ke_chunk_owner_unique").on(table.chunkId),
  }),
);
