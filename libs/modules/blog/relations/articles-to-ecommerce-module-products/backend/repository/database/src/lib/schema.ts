import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "bg";
export const table = "as_to_ee_me_ps_bd9";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
