import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table)
  .extend({
    title: z.record(z.string(), z.any()).default({}),
    subtitle: z.record(z.string(), z.any()).default({}),
    description: z.record(z.string(), z.any()).default({}),
    label: z.record(z.string(), z.any()).default({}),
    placeholder: z.record(z.string(), z.any()).default({}),
  })
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .extend({
    title: z.record(z.string(), z.any()).default({}),
    subtitle: z.record(z.string(), z.any()).default({}),
    description: z.record(z.string(), z.any()).default({}),
    label: z.record(z.string(), z.any()).default({}),
    placeholder: z.record(z.string(), z.any()).default({}),
  })
  .partial({ deletedAt: true });
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
