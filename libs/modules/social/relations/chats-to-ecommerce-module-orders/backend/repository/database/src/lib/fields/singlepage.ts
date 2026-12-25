import * as pgCore from "drizzle-orm/pg-core";
import { Table as Chat } from "@sps/social/models/chat/backend/repository/database";
import { Table as EcommerceModuleOrder } from "@sps/ecommerce/models/order/backend/repository/database";

export const fields = {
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
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
