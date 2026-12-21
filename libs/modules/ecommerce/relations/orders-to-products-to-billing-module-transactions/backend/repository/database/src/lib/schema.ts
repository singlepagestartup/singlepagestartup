import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "order_line_transaction";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
