import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "transaction_settlement";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.index("sps_bg_transaction_target").on(t.targetTransactionId),
    pg.index("sps_bg_transaction_source").on(t.sourceTransactionId),
  ],
);
