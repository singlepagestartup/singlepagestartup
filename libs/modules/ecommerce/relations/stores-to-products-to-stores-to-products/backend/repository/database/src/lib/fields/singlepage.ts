import * as pgCore from "drizzle-orm/pg-core";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("delivery"),
  orderIndex: pgCore.integer("order_index").notNull().default(0),
  className: pgCore.text("class_name"),
  sourceStoresToProductsId: pgCore.uuid("source_ss_to_ps_id").notNull(),
  targetStoresToProductsId: pgCore.uuid("target_ss_to_ps_id").notNull(),
  recurrence: pgCore
    .text("recurrence")
    .$type<"first" | "each">()
    .notNull()
    .default("first"),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
