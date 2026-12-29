import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  deletedAt: true,
  allowNegativeBalance: true,
});
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "allowNegativeBalance"
>;
export const dataDirectory = `${__dirname}/data`;
