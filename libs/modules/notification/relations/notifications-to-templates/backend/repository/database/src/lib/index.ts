import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { notificationIdSchema } from "@sps/notification/models/notification/backend/repository/database";

export const insertSchema = createInsertSchema(Table, {
  notificationId: notificationIdSchema,
}).omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table, {
  notificationId: notificationIdSchema,
}).partial({ deletedAt: true });
export type ISelectSchema = RecordSelection<typeof Table.$inferSelect>;
export type IInsertSchema = Omit<typeof Table.$inferInsert, "deletedAt">;
export const dataDirectory = `${__dirname}/data`;
