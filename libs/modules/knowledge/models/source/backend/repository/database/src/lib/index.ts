import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  deletedAt: true,
  indexAttempts: true,
});
export const selectSchema = createSelectSchema(Table)
  .omit({
    indexAttempts: true,
  })
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  "indexAttempts"
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "indexAttempts"
>;
export const dataDirectory = `${__dirname}/data`;
