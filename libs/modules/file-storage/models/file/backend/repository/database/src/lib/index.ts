import { createInsertSchema, createSelectSchema } from "drizzle-zod";
export * from "./schema";
import { Table } from "./schema";
import { z } from "zod";
import { undeterminedLanguageCode } from "@sps/shared-utils/localized-text";

const localizedTextSchema = z.record(z.string(), z.string());

export const insertSchema = createInsertSchema(Table, {
  alt: z
    .union([
      localizedTextSchema,
      z.string().transform((text) => ({ [undeterminedLanguageCode]: text })),
    ])
    .nullish(),
  title: localizedTextSchema.nullish(),
  file: z.custom<File>((v) => v instanceof File).or(z.string()),
}).omit({ privateDigest: true, legacyOriginId: true });
export const selectSchema = createSelectSchema(Table, {
  alt: localizedTextSchema.nullable(),
  title: localizedTextSchema.nullable(),
}).omit({
  privateDigest: true,
  legacyOriginId: true,
});
export type ISelectSchema = Omit<
  typeof Table.$inferSelect,
  "privateDigest" | "legacyOriginId"
>;
export type IInsertSchema = Omit<
  typeof Table.$inferInsert,
  "privateDigest" | "legacyOriginId" | "alt"
> & { alt?: z.input<typeof insertSchema.shape.alt> };
export const dataDirectory = `${__dirname}/data`;
