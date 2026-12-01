import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table, {
  minorUnitDigits: z.number().int().min(0).max(18).nullable().optional(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  rateFetchIntervalSeconds: z.number().int().min(60).max(2147483647).optional(),
  rateProvider: z.string().trim().min(1).max(100).nullable().optional(),
}).omit({ rateFetchCheckpoint: true });
export const selectSchema = createSelectSchema(Table);
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "rateFetchCheckpoint"
>;
export const dataDirectory = `${__dirname}/data`;
