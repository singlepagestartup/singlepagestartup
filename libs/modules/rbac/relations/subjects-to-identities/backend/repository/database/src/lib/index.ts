import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const associationFields = {
  id: true,
  createdAt: true,
  updatedAt: true,
  variant: true,
  orderIndex: true,
  className: true,
  subjectId: true,
  identityId: true,
} as const;
export const insertSchema = createInsertSchema(Table).pick(associationFields);
export const selectSchema = createSelectSchema(Table).pick(associationFields);
export type ISelectSchema = typeof Table.$inferSelect;
export type IInsertSchema = typeof Table.$inferInsert;
export const adminRecordColumns = {
  id: Table.id,
  variant: Table.variant,
  subjectId: Table.subjectId,
  identityId: Table.identityId,
};
export type IAdminRecord = Pick<ISelectSchema, keyof typeof adminRecordColumns>;
export const dataDirectory = `${__dirname}/data`;
