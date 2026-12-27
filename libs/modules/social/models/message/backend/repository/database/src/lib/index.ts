import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table)
  .omit({
    workReplyKey: true,
  })
  .extend({
    interaction: z.record(z.string(), z.any()).optional(),
    metadata: z.record(z.string(), z.any()).optional(),
  })
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .extend({
    interaction: z.record(z.string(), z.any()).default({}),
    metadata: z.record(z.string(), z.any()).default({}),
  })
  .partial({ deletedAt: true });
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
