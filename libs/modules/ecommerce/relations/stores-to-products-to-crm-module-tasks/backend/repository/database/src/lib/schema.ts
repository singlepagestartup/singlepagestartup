import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "tasks_to_offers";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.uniqueIndex("cm_tasks_to_offers_pair").on(t.taskId, t.offerId),
    pgCore.index("cm_tasks_to_offers_target").on(t.offerId),
  ],
);
