import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { operationVariant, Table } from "./schema";
import { z } from "zod";

export const insertSchema = createInsertSchema(Table)
  .omit({ id: true })
  .extend({
    expiresAt: z.date().optional(),
    variant: z
      .string()
      .refine(
        (variant) => variant !== operationVariant,
        "Reserved action variant",
      )
      .optional(),
    payload: z.record(z.string(), z.any()).default({}),
  })
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .extend({
    expiresAt: z.date(),
    payload: z.record(z.string(), z.any()).default({}),
  })
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  "expiresAt"
> & {
  expiresAt: Date;
};
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "expiresAt"
> & {
  expiresAt?: Date;
};
export const dataDirectory = `${__dirname}/data`;
