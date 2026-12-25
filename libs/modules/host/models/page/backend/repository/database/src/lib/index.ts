import type { RecordSelection } from "@sps/shared-utils";
import { entityMetadataSchema } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table, {
  metadata: entityMetadataSchema.optional(),
  slug: (schema) => schema.trim().min(1),
}).omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table, {
  metadata: entityMetadataSchema,
}).partial({ deletedAt: true });
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
