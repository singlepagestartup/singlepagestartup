import * as pg from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const roles = [
  "servicing",
  "revenue",
  "work-funding",
  "commission",
  "exchange",
  "bank-settlement",
] as const;
export type TWalletRole = (typeof roles)[number];
export const moduleName = "sps_ee";
export const table = "store_wallet";
export const Table = pg.pgTable(
  `${moduleName}_${table}`,
  {
    ...fields,
  },
  (t) => [
    pg.index("sps_ee_store_wallet_servicing").on(t.walletId, t.variant),
    pg.index("sps_ee_store_wallet_assignment").on(t.storeId, t.variant),
  ],
);
