import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const privateFields = {
  fulfillmentWork: true,
  bankQuote: true,
} as const;
export const insertSchema = createInsertSchema(Table)
  .omit(privateFields)
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .omit(privateFields)
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  keyof typeof privateFields
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | keyof typeof privateFields
>;
export const dataDirectory = `${__dirname}/data`;
