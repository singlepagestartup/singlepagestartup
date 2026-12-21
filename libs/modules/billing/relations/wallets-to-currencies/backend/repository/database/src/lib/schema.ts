import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";
export const moduleName = "sps_bg";
export const table = "wallet_currency";

export const Table = pg.pgTable(
  "sps_bg_wallet_currency",
  {
    ...fields,
  },
  (t) => [
    pg.index("sps_bg_wallet_currency_lookup").on(t.walletId, t.currencyId),
  ],
);
