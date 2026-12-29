import * as pg from "drizzle-orm/pg-core";

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg.timestamp("created_at").defaultNow().notNull(),
  updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
  allowNegativeBalance: pg
    .boolean("allow_negative_balance")
    .default(false)
    .notNull(),
  title: pg.text("title"),
  variant: pg.text("variant").default("default").notNull(),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
