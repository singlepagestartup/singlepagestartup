import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const privateSubjectState = {
  agentServicesSelections: true,
  socialThreadReadCursors: true,
  socialThreadReadsSince: true,
} as const;
export const storedInsertSchema =
  createInsertSchema(Table).omit(privateSubjectState);
export const storedSelectSchema =
  createSelectSchema(Table).omit(privateSubjectState);
/** Internal session operations read and write the revocation mark. */
export const insertSchema = storedInsertSchema.omit({ tokensValidAfter: true });
export const selectSchema = storedSelectSchema.omit({ tokensValidAfter: true });
export type IStoredSelectSchema = Omit<
  typeof Table.$inferSelect,
  keyof typeof privateSubjectState
>;
export type ISelectSchema = Omit<IStoredSelectSchema, "tokensValidAfter">;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  keyof typeof privateSubjectState | "tokensValidAfter"
>;
export const dataDirectory = `${__dirname}/data`;
