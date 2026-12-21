import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "task_event_order_file";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
