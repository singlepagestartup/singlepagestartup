import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "tasks_to_orders";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.uniqueIndex("cm_tasks_to_orders_pair").on(t.taskId, t.orderId),
    pgCore.index("cm_tasks_to_orders_target").on(t.orderId),
  ],
);
