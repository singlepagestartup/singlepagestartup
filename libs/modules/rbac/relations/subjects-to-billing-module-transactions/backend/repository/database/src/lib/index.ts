import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table } from "./schema";

export * from "./schema";

export const insertSchema = createInsertSchema(Table);
export const selectSchema = createSelectSchema(Table);
export const adminRecordSchema = selectSchema.pick({
  id: true,
  createdAt: true,
  updatedAt: true,
  transactionId: true,
  storeId: true,
  actorId: true,
  senderId: true,
  recipientId: true,
  advanceRecipientId: true,
  settlementProviderSubjectId: true,
});
export type IInsertSchema = typeof Table.$inferInsert;
export type ISelectSchema = typeof Table.$inferSelect;
export const dataDirectory = `${__dirname}/data`;
