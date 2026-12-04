import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

export const insertSchema = createInsertSchema(Table);
export const selectSchema = createSelectSchema(Table);
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = typeof Table.$inferInsert;
export const adminRecordColumns = {
  id: Table.id,
  variant: Table.variant,
  subjectId: Table.subjectId,
  identityId: Table.identityId,
};
export type IAdminRecord = Pick<
  ISelectSchema,
  keyof typeof adminRecordColumns
> & { storeId?: string | null; ownerId?: string | null };
export const dataDirectory = `${__dirname}/data`;
