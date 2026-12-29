import type { RecordSelection } from "@sps/shared-utils";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";
import { undeterminedLanguageCode } from "@sps/shared-utils/localized-text";

const localizedTextSchema = z.record(z.string(), z.string());
// Files imported before seed validation can still contain a JSON string.
const alternativeTextSchema = z.union([
  localizedTextSchema,
  z.string().transform((text) => ({ [undeterminedLanguageCode]: text })),
]);

export const insertSchema = createInsertSchema(Table, {
  alt: alternativeTextSchema.nullish(),
  title: localizedTextSchema.nullish(),
  file: z.custom<File>((v) => v instanceof File).or(z.string()),
}).omit({ deletedAt: true, privateDigest: true, legacyOriginId: true });
export const selectSchema = createSelectSchema(Table, {
  file: z
    .string()
    .transform((value) => (value.startsWith("private:") ? "" : value)),
  alt: alternativeTextSchema.nullable(),
  title: localizedTextSchema.nullable(),
})
  .omit({
    privateDigest: true,
    legacyOriginId: true,
  })
  .partial({ deletedAt: true });
export type ISelectSchema = Omit<
  RecordSelection<typeof Table.$inferSelect>,
  "privateDigest" | "legacyOriginId"
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "deletedAt" | "privateDigest" | "legacyOriginId" | "alt"
> & { alt?: z.input<typeof insertSchema.shape.alt> };
export const dataDirectory = `${__dirname}/data`;
