import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_cm";
export const table = "funnels_to_offers";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (t) => [
    pgCore.uniqueIndex("cm_funnels_to_offers_pair").on(t.funnelId, t.offerId),
    pgCore.uniqueIndex("cm_funnels_to_offers_offer").on(t.offerId),
  ],
);
