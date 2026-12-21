import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "payment_offer_attribute";
export const Table = pg.pgTable(`${moduleName}_${table}`, {
  ...fields,
});
