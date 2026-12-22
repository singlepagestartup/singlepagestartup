import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "ht";
export const table = "ps_to_fe_se_me_fs_n8w";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
