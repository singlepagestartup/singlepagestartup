import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "bg";
export const table = "ws_to_cs_b03";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
