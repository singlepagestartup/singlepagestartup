import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  deletedAt: true,
  emailVerifiedAt: true,
});
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
/** Public Identity fields for all HTTP, SDK and MCP callers, including operators. */
export const outputSchema = selectSchema.omit({
  password: true,
  salt: true,
  code: true,
  emailVerifiedAt: true,
});
export type ISelectSchema = z.infer<typeof outputSchema>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "emailVerifiedAt"
>;
export const dataDirectory = `${__dirname}/data`;
