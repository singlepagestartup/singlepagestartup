import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "task_to_task";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
