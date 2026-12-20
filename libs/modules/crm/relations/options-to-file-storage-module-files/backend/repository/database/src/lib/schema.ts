import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "cm";
export const table = "os_to_fs_se_me_fe_gwo";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
