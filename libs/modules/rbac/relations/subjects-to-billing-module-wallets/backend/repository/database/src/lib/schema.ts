import * as pg from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";
export const moduleName = "sps_rc";
export const table = "subject_wallet";

export const Table = pg.pgTable(
  "sps_rc_subject_wallet",
  {
    ...fields,
  },
  (t) => [
    pg
      .uniqueIndex("sps_rc_default_wallet_owner")
      .on(t.subjectId)
      .where(sql`${t.variant} = 'default' AND ${t.deletedAt} IS NULL`),
  ],
);
