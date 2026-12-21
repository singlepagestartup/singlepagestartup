import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_sl";
export const table = "source_scope_thread";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
