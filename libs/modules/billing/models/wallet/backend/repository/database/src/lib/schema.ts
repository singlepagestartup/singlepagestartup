import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "wallet";

export const Table = pg.pgTable("sps_bg_wallet", {
  ...fields,
});
