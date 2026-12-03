import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table, type IPurchaseSnapshot } from "./schema";

export const insertSchema = createInsertSchema(Table).omit({
  walletPurchaseTerms: true,
});
export const selectSchema = createSelectSchema(Table).omit({
  walletPurchaseTerms: true,
});
export type ISelectSchema = Omit<
  typeof Table.$inferSelect,
  "walletPurchaseTerms" | "purchaseSnapshot"
> & { purchaseSnapshot: IPurchaseSnapshot | null };
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "walletPurchaseTerms"
>;
export const dataDirectory = `${__dirname}/data`;

/** Selected endpoints resolved through this row’s typed relations. */
export type IPaymentAllocationSelection = {
  offerId: string | null;
  orderLineId: string | null;
};
