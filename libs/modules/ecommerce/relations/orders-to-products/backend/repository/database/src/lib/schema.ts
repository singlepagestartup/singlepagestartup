import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export type { IOrderLineDestination } from "./fields/singlepage";

export const moduleName = "sps_ee";
export const table = "os_to_ps_d4c";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
