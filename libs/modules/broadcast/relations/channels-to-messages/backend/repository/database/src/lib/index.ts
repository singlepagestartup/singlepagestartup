import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";

const workerFields = {
  feedVisible: true,
  deliveryKey: true,
  receipt: true,
  claimedAt: true,
  startedAt: true,
  leaseUntil: true,
  finishedAt: true,
} as const;
export const insertSchema = createInsertSchema(Table)
  .omit(workerFields)
  .omit({ deletedAt: true });
export const selectSchema = createSelectSchema(Table)
  .omit(workerFields)
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  keyof typeof workerFields
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | keyof typeof workerFields
>;
export const dataDirectory = `${__dirname}/data`;
