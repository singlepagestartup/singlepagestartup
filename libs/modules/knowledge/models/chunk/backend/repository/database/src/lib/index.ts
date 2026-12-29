import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";
export * from "./schema";
import { Table } from "./schema";

const metadataSchema = z.record(z.string(), z.unknown());
const embeddingSchema = z.array(z.number()).length(768);

export const insertSchema = createInsertSchema(Table)
  .extend({
    embedding: embeddingSchema,
    metadata: metadataSchema.optional(),
  })
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .extend({
    embedding: embeddingSchema,
    metadata: metadataSchema,
  })
  .partial({ deletedAt: true });
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
