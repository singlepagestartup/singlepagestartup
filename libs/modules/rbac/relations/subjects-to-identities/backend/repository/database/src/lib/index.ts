import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const privateFields = {
  label: true,
  externalAccount: true,
  version: true,
  active: true,
  terms: true,
} as const;
export const insertSchema = createInsertSchema(Table).omit(privateFields);
export const selectSchema = createSelectSchema(Table).omit(privateFields);
export type ISelectSchema = z.infer<typeof selectSchema>;
export type IInsertSchema = z.infer<typeof insertSchema>;
export const dataDirectory = `${__dirname}/data`;
