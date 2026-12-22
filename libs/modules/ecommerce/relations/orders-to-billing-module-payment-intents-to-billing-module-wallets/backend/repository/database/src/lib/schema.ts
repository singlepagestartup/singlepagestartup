import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "payment_deposit_wallet";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
