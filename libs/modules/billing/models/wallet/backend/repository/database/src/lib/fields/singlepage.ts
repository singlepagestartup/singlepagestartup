import * as pg from "drizzle-orm/pg-core";

export const fields = {
  id: pg.uuid("id").primaryKey().defaultRandom(),
  createdAt: pg.timestamp("created_at").defaultNow().notNull(),
  updatedAt: pg.timestamp("updated_at").defaultNow().notNull(),
  variant: pg.text("variant").default("default").notNull(),
  currencyMode: pg.text("currency_mode", { enum: ["single", "multi"] }),
  allowedCurrencyIds: pg.uuid("allowed_currency_ids").array(),
  deletedAt: pg.timestamp("deleted_at", { withTimezone: true, precision: 3 }),
};
