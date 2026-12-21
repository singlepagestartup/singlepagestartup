import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export type { IOfferSettings } from "./fields/singlepage";

export const moduleName = "sps_ee";
export const table = "ss_to_ps_vn7";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
