import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_bg";
export const table = "transaction_wallet";
export const Table = pg.pgTable(
  "sps_bg_transaction_wallet",
  {
    ...fields,
  },
  (t) => [
    pg
      .index("sps_bg_transaction_wallet_parties")
      .on(t.transactionId, t.variant),
    pg.index("sps_bg_wallet_transactions").on(t.walletId),
  ],
);
