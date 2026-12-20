import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "rc";
export const table = "ws_to_em_me_ws_c76";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    ownerTarget: pgCore
      .unique()
      .on(table.widgetId, table.ecommerceModuleWidgetId),
  }),
);
