import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "store_wallet_transaction";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
