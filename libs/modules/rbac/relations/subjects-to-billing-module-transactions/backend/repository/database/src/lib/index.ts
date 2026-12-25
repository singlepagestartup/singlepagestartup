import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table } from "./schema";

export * from "./schema";

const privateWorkFields = {
  operationKey: true,
  providerWork: true,
  workFunding: true,
} as const;
export const storedInsertSchema = createInsertSchema(Table).omit({
  deletedAt: true,
});
export const insertSchema = storedInsertSchema.omit(privateWorkFields);
export const selectSchema = createSelectSchema(Table)
  .omit(privateWorkFields)
  .partial({ deletedAt: true });
export type IInsertSchema = z.infer<typeof insertSchema>;
export type ISelectSchema = z.infer<typeof selectSchema>;
export const dataDirectory = `${__dirname}/data`;
