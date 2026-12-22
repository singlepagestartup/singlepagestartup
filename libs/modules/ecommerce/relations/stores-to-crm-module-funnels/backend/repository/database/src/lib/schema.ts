import * as pgCore from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { fields } from "./fields";

export const moduleName = "sps_ee";
export const table = "stores_to_crm_funnels";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.uniqueIndex("ee_store_funnel_owner").on(t.funnelId),
    pgCore.uniqueIndex("ee_store_funnel_slug").on(t.storeId, t.slug),
    pgCore.check(
      "ee_store_funnel_slug_format",
      sql`length(${t.slug}) <= 200 AND ${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND ${t.slug} <> 'new'`,
    ),
  ],
);
