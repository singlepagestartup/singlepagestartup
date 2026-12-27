import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const privateSubjectState = {
  agentServicesSelections: true,
  socialThreadReadCursors: true,
  socialThreadReadsSince: true,
} as const;
export const storedInsertSchema = createInsertSchema(Table)
  .omit(privateSubjectState)
  .omit({ deletedAt: true });
export const storedSelectSchema = createSelectSchema(Table)
  .omit(privateSubjectState)
  .partial({ deletedAt: true });
/** Internal session operations read and write the revocation mark. */
export const insertSchema = storedInsertSchema.omit({ tokensValidAfter: true });
export const selectSchema = storedSelectSchema.omit({ tokensValidAfter: true });
export type IStoredSelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  keyof typeof privateSubjectState
>;
export type ISelectSchema = Omit<IStoredSelectSchema, "tokensValidAfter">;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | keyof typeof privateSubjectState | "tokensValidAfter"
>;
export const dataDirectory = `${__dirname}/data`;
