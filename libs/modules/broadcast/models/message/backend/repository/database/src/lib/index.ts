import type { RecordSelection } from "@sps/shared-utils";
import { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table)
  .extend({
    expiresAt: z.date().optional(),
  })
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
