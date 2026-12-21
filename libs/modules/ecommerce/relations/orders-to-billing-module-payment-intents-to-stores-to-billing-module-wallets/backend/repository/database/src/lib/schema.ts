import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "payment_wallet_assignment";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
