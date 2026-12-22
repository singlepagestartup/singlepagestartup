import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "ws_to_cm_me_ws_l65";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    ownerTarget: pgCore.unique().on(table.widgetId, table.crmModuleWidgetId),
  }),
);
