import * as pgCore from "drizzle-orm/pg-core";
import { Table as Chat } from "@sps/social/models/chat/backend/repository/database";
import { Table as EcommerceModuleOrder } from "@sps/ecommerce/models/order/backend/repository/database";

export const moduleName = "sl";
export const table = "chat_to_ecommerce_order";
const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(
  table,
  {
    id: pgCore.uuid("id").primaryKey().defaultRandom(),
    createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
    updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
    variant: pgCore.text("variant").notNull().default("default"),
    orderIndex: pgCore.integer("order_index").notNull().default(0),
    className: pgCore.text("class_name"),
    chatId: pgCore
      .uuid("chat_id")
      .notNull()
      .references(() => Chat.id, { onDelete: "cascade" }),
    ecommerceModuleOrderId: pgCore
      .uuid("ecommerce_order_id")
      .notNull()
      .references(() => EcommerceModuleOrder.id, { onDelete: "cascade" }),
  },
  (row) => [
    pgCore.index("sl_chat_order_lookup").on(row.chatId),
    pgCore.index("sl_order_chat_lookup").on(row.ecommerceModuleOrderId),
  ],
);
