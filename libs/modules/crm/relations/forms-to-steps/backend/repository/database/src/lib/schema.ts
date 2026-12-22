import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "cm";
export const table = "fs_to_ss_kqx";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
