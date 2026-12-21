import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "store_assistant_customer";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
