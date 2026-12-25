import { sql } from "drizzle-orm";
import * as pgCore from "drizzle-orm/pg-core";

export const fields = {
  id: pgCore.uuid("id").primaryKey().defaultRandom(),
  createdAt: pgCore.timestamp("created_at").notNull().defaultNow(),
  updatedAt: pgCore.timestamp("updated_at").notNull().defaultNow(),
  variant: pgCore.text("variant").notNull().default("default"),
  expiresAt: pgCore
    .timestamp("expires_at", { mode: "date" })
    .default(sql`NOW() + INTERVAL '6 hours'`),
  payload: pgCore.jsonb("payload").$type<{ [key: string]: any }>().default({}),
  /**
   * Single-use mark. It is a column rather than a payload key so that a
   * conditional update can claim the row in one write.
   */
  consumedAt: pgCore.timestamp("consumed_at", { mode: "date" }),
  deletedAt: pgCore.timestamp("deleted_at", {
    withTimezone: true,
    precision: 3,
  }),
};
