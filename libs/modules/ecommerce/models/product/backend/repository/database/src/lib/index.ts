import { entityMetadataSchema, richTextToPlainText } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

const shortDescriptionSchema = z
  .record(
    z.string(),
    z.string().transform((value) => richTextToPlainText(value)),
  )
  .default({});

export const insertSchema = createInsertSchema(Table, {
  kind: z.string().trim().min(1).optional(),
  metadata: entityMetadataSchema.optional(),
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  shortDescription: shortDescriptionSchema,
  description: z.record(z.string(), z.any()).default({}),
});
export const selectSchema = createSelectSchema(Table, {
  metadata: entityMetadataSchema,
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  shortDescription: shortDescriptionSchema,
  description: z.record(z.string(), z.any()).default({}),
});
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = typeof Table.$inferInsert;
export const dataDirectory = `${__dirname}/data`;
