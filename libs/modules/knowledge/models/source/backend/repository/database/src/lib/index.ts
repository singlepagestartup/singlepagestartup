import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  indexAttempts: true,
});
export const selectSchema = createSelectSchema(Table).omit({
  indexAttempts: true,
});
export type ISelectSchema = Omit<typeof Table.$inferSelect, "indexAttempts">;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "indexAttempts">;
export const dataDirectory = `${__dirname}/data`;
