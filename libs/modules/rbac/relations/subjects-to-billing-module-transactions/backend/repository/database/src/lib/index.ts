import { z } from "zod";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table } from "./schema";

export * from "./schema";

export const insertSchema = createInsertSchema(Table);
export const selectSchema = createSelectSchema(Table);
export const subjectTransactionSchema = selectSchema
  .pick({
    id: true,
    createdAt: true,
    updatedAt: true,
    transactionId: true,
    variant: true,
    subjectId: true,
  })
  .extend({
    storeId: z.uuid().nullable(),
    senderId: z.uuid().nullable(),
    recipientId: z.uuid().nullable(),
    advanceRecipientId: z.uuid().nullable(),
  });
export type IInsertSchema = typeof Table.$inferInsert;
export type ISelectSchema = typeof Table.$inferSelect;
export const dataDirectory = `${__dirname}/data`;
