import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const privateSubjectState = {
  agentServicesSelections: true,
  socialThreadReadCursors: true,
  socialThreadReadsSince: true,
} as const;
export const insertSchema = createInsertSchema(Table).omit(privateSubjectState);
export const selectSchema = createSelectSchema(Table).omit(privateSubjectState);
export type ISelectSchema = Omit<
  typeof Table.$inferSelect,
  keyof typeof privateSubjectState
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  keyof typeof privateSubjectState
>;
export const dataDirectory = `${__dirname}/data`;
