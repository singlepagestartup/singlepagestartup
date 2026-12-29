import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  deletedAt: true,
  walletPurchaseTerms: true,
});
export const selectSchema = createSelectSchema(Table)
  .omit({
    walletPurchaseTerms: true,
  })
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  "walletPurchaseTerms"
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "walletPurchaseTerms"
>;
export const dataDirectory = `${__dirname}/data`;
