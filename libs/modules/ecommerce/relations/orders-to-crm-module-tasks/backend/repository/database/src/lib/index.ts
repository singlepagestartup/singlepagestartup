import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table } from "./schema";

export * from "./schema";

export const insertSchema = createInsertSchema(Table).omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export const dataDirectory = `${__dirname}/data`;
