import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_sl";
export const table = "action_task_stage";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
