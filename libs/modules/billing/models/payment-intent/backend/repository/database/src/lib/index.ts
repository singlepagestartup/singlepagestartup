import type { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table).partial({
  deletedAt: true,
});
export const outputSchema = selectSchema.omit({
  checkoutProvider: true,
  checkoutMetadata: true,
  checkoutDispatchState: true,
  checkoutDispatchStartedAt: true,
});
export const serverManagedCheckoutFields = Object.keys(
  selectSchema.shape,
).filter(
  (field) => field === "checkoutCurrencyId" || !(field in outputSchema.shape),
);
export type ISelectSchema = z.infer<typeof outputSchema>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
