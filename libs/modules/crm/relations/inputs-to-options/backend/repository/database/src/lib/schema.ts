import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "cm";
export const table = "is_to_os_q4g";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
