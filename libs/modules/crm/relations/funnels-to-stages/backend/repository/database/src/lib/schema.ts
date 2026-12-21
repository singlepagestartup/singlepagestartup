import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "funnels_to_stages";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.uniqueIndex("cm_funnels_to_stages_pair").on(t.funnelId, t.stageId),
    pgCore.index("cm_funnels_to_stages_order").on(t.funnelId, t.position),
  ],
);
