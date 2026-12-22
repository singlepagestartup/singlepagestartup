import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_sl";
export const table = "source_scope_offer";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
