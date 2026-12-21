import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export const moduleName = "sl";
export const table = "chat_to_ecommerce_order";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    ...fields,
  },
  (row) => [
    pgCore.index("sl_chat_order_lookup").on(row.chatId),
    pgCore.index("sl_order_chat_lookup").on(row.ecommerceModuleOrderId),
  ],
);
