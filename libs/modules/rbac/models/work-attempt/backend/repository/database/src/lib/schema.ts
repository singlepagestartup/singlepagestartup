import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "work_attempt";
export const Table = pg.pgTable(`${moduleName}_${table}`, fields, (t) => [
  pg.index("rc_work_recovery").on(t.state, t.updatedAt),
]);
