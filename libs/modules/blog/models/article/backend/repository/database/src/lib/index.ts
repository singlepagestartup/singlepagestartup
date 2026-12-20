import { metadataSchema } from "@sps/shared-utils/metadata";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table, {
  metadata: metadataSchema.optional(),
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  subtitle: z.record(z.string(), z.any()).default({}),
  description: z.record(z.string(), z.any()).default({}),
});
export const selectSchema = createSelectSchema(Table, {
  metadata: metadataSchema,
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  subtitle: z.record(z.string(), z.any()).default({}),
  description: z.record(z.string(), z.any()).default({}),
});
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = typeof Table.$inferInsert;
export const dataDirectory = `${__dirname}/data`;
