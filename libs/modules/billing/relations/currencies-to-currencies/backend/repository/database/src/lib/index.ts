import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { Table as Observation } from "./observation";

export { Table, table, moduleName } from "./pair";
export { Table as Schedule } from "./schedule";
export { Observation };

// The original public GET endpoints return observations.
export const insertSchema = createInsertSchema(Observation);
export const selectSchema = createSelectSchema(Observation);
export type ISelectSchema = typeof Observation.$inferSelect;
export type IInsertSchema = typeof Observation.$inferInsert;
export const dataDirectory = `${__dirname}/data`;
