import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const privateFields = {
  fulfillmentWork: true,
  bankQuote: true,
  walletCheckout: true,
  checkoutOrderId: true,
  walletReceiptId: true,
} as const;
export const insertSchema = createInsertSchema(Table).omit(privateFields);
export const selectSchema = createSelectSchema(Table).omit(privateFields);
export type ISelectSchema = Omit<
  typeof Table.$inferSelect,
  keyof typeof privateFields
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  keyof typeof privateFields
>;
export const dataDirectory = `${__dirname}/data`;
