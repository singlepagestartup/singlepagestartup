import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_rc";
export const table = "execution";
export const Table = pg.pgTable(`${moduleName}_${table}`, fields, (t) => [
  pg.index("rc_execution_recovery").on(t.state, t.updatedAt),
]);
