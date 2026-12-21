import { metadataSchema } from "@sps/shared-utils/metadata";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { supportedMcpServerIdentifiers, Table } from "./schema";
import { z } from "zod";

const allowedMcpServerIdsSchema = z
  .array(z.enum(supportedMcpServerIdentifiers))
  .default([]);

export const insertSchema = createInsertSchema(Table, {
  metadata: metadataSchema.optional(),
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  subtitle: z.record(z.string(), z.any()).default({}),
  description: z.record(z.string(), z.any()).default({}),
  allowedMcpServerIds: allowedMcpServerIdsSchema,
});
export const selectSchema = createSelectSchema(Table, {
  metadata: metadataSchema,
}).extend({
  title: z.record(z.string(), z.any()).default({}),
  subtitle: z.record(z.string(), z.any()).default({}),
  description: z.record(z.string(), z.any()).default({}),
  allowedMcpServerIds: allowedMcpServerIdsSchema,
});
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = typeof Table.$inferInsert;
export const dataDirectory = `${__dirname}/data`;
