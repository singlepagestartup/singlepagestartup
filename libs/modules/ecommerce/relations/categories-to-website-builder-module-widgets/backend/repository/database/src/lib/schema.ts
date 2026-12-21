import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "ee";
export const table = "cs_to_we_br_me_ws_bfm";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
