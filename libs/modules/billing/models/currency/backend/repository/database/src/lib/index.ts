import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table, {
  minorUnitDigits: z.number().int().min(0).max(18).nullable().optional(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
}).omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
