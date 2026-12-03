import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  walletPurchaseTerms: true,
});
export const selectSchema = createSelectSchema(Table).omit({
  walletPurchaseTerms: true,
});
export type ISelectSchema = Omit<
  typeof Table.$inferSelect,
  "walletPurchaseTerms"
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "walletPurchaseTerms"
>;
export const dataDirectory = `${__dirname}/data`;
