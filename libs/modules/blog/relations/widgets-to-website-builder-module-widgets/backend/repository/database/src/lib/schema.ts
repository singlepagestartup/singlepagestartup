import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sps_blog";
export const table = "ws_to_we_br_me_ws_c76";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (table) => ({
    ownerTarget: pgCore
      .unique()
      .on(table.widgetId, table.websiteBuilderModuleWidgetId),
  }),
);
