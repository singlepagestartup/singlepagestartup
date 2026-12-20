import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "request_task_event";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
