import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table } from "./schema";

export * from "./schema";

const privateWorkFields = {
  operationKey: true,
  providerWork: true,
  workFunding: true,
} as const;
export const storedInsertSchema = createInsertSchema(Table);
export const insertSchema = storedInsertSchema.omit(privateWorkFields);
export const selectSchema = createSelectSchema(Table).omit(privateWorkFields);
export type IInsertSchema = z.infer<typeof insertSchema>;
export type ISelectSchema = z.infer<typeof selectSchema>;
export const dataDirectory = `${__dirname}/data`;
