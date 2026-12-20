import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "cm";
export const table = "ss_to_is_5ac";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
