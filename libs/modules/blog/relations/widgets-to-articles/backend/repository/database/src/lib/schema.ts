import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "bg";
export const table = "ws_to_as_y18";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
