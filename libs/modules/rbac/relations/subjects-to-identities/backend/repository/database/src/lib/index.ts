import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const associationFields = {
  id: true,
  createdAt: true,
  updatedAt: true,
  variant: true,
  orderIndex: true,
  className: true,
  subjectId: true,
  identityId: true,
} as const;
export const insertSchema = createInsertSchema(Table).pick(associationFields);
export const selectSchema = createSelectSchema(Table).pick(associationFields);
export type ISelectSchema = z.infer<typeof selectSchema>;
export type IInsertSchema = z.infer<typeof insertSchema>;
export const dataDirectory = `${__dirname}/data`;
