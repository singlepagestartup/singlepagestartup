import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "funnels_to_tasks";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.check(
      "cm_funnels_to_tasks_variant",
      sql`${t.variant} in ('primary', 'related')`,
    ),
    pgCore
      .uniqueIndex("cm_funnels_to_tasks_pair")
      .on(t.funnelId, t.taskId)
      .where(sql`${t.deletedAt} IS NULL`),
    pgCore
      .uniqueIndex("cm_funnels_to_tasks_primary")
      .on(t.taskId)
      .where(sql`${t.variant} = 'primary' AND ${t.deletedAt} IS NULL`),
    pgCore.index("cm_funnels_to_tasks_task").on(t.taskId),
  ],
);
