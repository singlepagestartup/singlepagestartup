import { z } from "zod";

export function unwrapContentField(schema: z.core.$ZodType | undefined) {
  let current = schema;
  while (current) {
    if (
      current instanceof z.ZodOptional ||
      current instanceof z.ZodNullable ||
      current instanceof z.ZodDefault ||
      current instanceof z.ZodCatch ||
      current instanceof z.ZodPrefault ||
      current instanceof z.ZodReadonly
    ) {
      current = current.unwrap();
      continue;
    }
    if (current instanceof z.ZodPipe) {
      current =
        current.out instanceof z.ZodTransform ? current.in : current.out;
      continue;
    }
    if (current instanceof z.ZodType) {
      return current;
    }
    break;
  }
  return undefined;
}

export const ContentEntityKeySchema = z.string().min(1);

export const ContentFilterMethodSchema = z.enum([
  "eq",
  "ne",
  "not",
  "gt",
  "gte",
  "lt",
  "lte",
  "like",
  "ilike",
  "notLike",
  "notIlike",
  "inArray",
  "notInArray",
  "isNull",
  "isNotNull",
]);

const JsonPrimitiveSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const ContentFilterSchema = z.object({
  column: z.string().min(1),
  method: ContentFilterMethodSchema,
  value: z
    .union([
      JsonPrimitiveSchema,
      z.array(JsonPrimitiveSchema),
      z.record(z.string(), z.any()),
    ])
    .optional(),
});

export const ContentFiltersSchema = z.object({
  and: z.array(ContentFilterSchema).optional(),
});

export const ContentOrderBySchema = z.object({
  and: z
    .array(
      z.object({
        column: z.string().min(1),
        method: z.enum(["asc", "desc"]),
      }),
    )
    .optional(),
});

export const ContentEntitySelectorSchema = z.object({
  entity: ContentEntityKeySchema,
});

export const ContentEntityDescribeInputSchema = ContentEntitySelectorSchema;

export const ContentModelSelectorSchema = z.object({
  module: z.string().min(1),
  model: z.string().min(1),
});

export const ContentRelationSelectorSchema = z.object({
  module: z.string().min(1),
  relation: z.string().min(1),
});

const DeletedOnly = z
  .literal("only")
  .optional()
  .describe(
    "Set to only to read deleted records with the caller's deleted-record permission. Omit for active records.",
  );
const ContentQueryInputShape = {
  deleted: DeletedOnly,
  filters: ContentFiltersSchema.optional(),
  orderBy: ContentOrderBySchema.optional(),
  limit: z.number().int().min(1).max(100).default(25),
  offset: z.number().int().min(0).optional(),
};

export const ContentFindInputSchema = ContentEntitySelectorSchema.extend(
  ContentQueryInputShape,
);

export const ContentModelFindInputSchema = ContentModelSelectorSchema.extend({
  ...ContentQueryInputShape,
  fields: z
    .array(z.string().min(1))
    .min(1)
    .optional()
    .describe(
      "Top-level fields to return from each matching record. Omit for complete records.",
    ),
});

export const ContentRelationFindInputSchema =
  ContentRelationSelectorSchema.extend(ContentQueryInputShape);

const countShape = {
  deleted: DeletedOnly,
  filters: ContentFiltersSchema.optional(),
};
export const ContentCountInputSchema =
  ContentEntitySelectorSchema.extend(countShape);
export const ContentModelCountInputSchema =
  ContentModelSelectorSchema.extend(countShape);
export const ContentRelationCountInputSchema =
  ContentRelationSelectorSchema.extend(countShape);

const idShape = { id: z.string().min(1) };
const readShape = { ...idShape, deleted: DeletedOnly };
export const ContentGetByIdInputSchema =
  ContentEntitySelectorSchema.extend(readShape);
export const ContentModelGetByIdInputSchema =
  ContentModelSelectorSchema.extend(readShape);
export const ContentRelationGetByIdInputSchema =
  ContentRelationSelectorSchema.extend(readShape);

export const ContentCreateInputSchema = ContentEntitySelectorSchema.extend({
  data: z.record(z.string(), z.any()),
  dryRun: z.boolean().default(true),
});

export const ContentModelCreateInputSchema = ContentModelSelectorSchema.extend({
  data: z.record(z.string(), z.any()),
  dryRun: z.boolean().default(true),
});

export const ContentRelationCreateInputSchema =
  ContentRelationSelectorSchema.extend({
    data: z.record(z.string(), z.any()),
    dryRun: z.boolean().default(true),
  });

const updateShape = {
  ...idShape,
  data: z.record(z.string(), z.any()),
  dryRun: z.boolean().default(true),
};
export const ContentUpdateInputSchema =
  ContentEntitySelectorSchema.extend(updateShape);
export const ContentModelUpdateInputSchema =
  ContentModelSelectorSchema.extend(updateShape);
export const ContentRelationUpdateInputSchema =
  ContentRelationSelectorSchema.extend(updateShape);

const confirmationShape = {
  ...idShape,
  confirm: z.literal(true),
  confirmationToken: z.string().min(1),
};
const ContentRecordIdInputSchema = ContentEntitySelectorSchema.extend(idShape);
export const ContentDeletePreviewInputSchema = ContentRecordIdInputSchema;
export const ContentModelDeletePreviewInputSchema =
  ContentModelSelectorSchema.extend(idShape);
export const ContentRelationDeletePreviewInputSchema =
  ContentRelationSelectorSchema.extend(idShape);
export const ContentDeleteApplyInputSchema =
  ContentEntitySelectorSchema.extend(confirmationShape);
export const ContentModelDeleteApplyInputSchema =
  ContentModelSelectorSchema.extend(confirmationShape);
export const ContentRelationDeleteApplyInputSchema =
  ContentRelationSelectorSchema.extend(confirmationShape);

const deletedAt = z.iso
  .datetime()
  .describe(
    "Copy the deletedAt timestamp from the deleted record or destroy preview.",
  );
const restoreShape = { ...idShape, deletedAt };
const destroyShape = { ...confirmationShape, deletedAt };
export const ContentModelRestoreInputSchema =
  ContentModelSelectorSchema.extend(restoreShape);
export const ContentRelationRestoreInputSchema =
  ContentRelationSelectorSchema.extend(restoreShape);
export const ContentModelDestroyPreviewInputSchema =
  ContentModelSelectorSchema.extend(idShape);
export const ContentRelationDestroyPreviewInputSchema =
  ContentRelationSelectorSchema.extend(idShape);
export const ContentModelDestroyApplyInputSchema =
  ContentModelSelectorSchema.extend(destroyShape);
export const ContentRelationDestroyApplyInputSchema =
  ContentRelationSelectorSchema.extend(destroyShape);

export const ContentRestoreInputSchema = z.union([
  ContentModelRestoreInputSchema,
  ContentRelationRestoreInputSchema,
]);
export const ContentDestroyPreviewInputSchema = z.union([
  ContentModelDestroyPreviewInputSchema,
  ContentRelationDestroyPreviewInputSchema,
]);
export const ContentDestroyApplyInputSchema = z.union([
  ContentModelDestroyApplyInputSchema,
  ContentRelationDestroyApplyInputSchema,
]);

export const LocalizedFieldUpdateInputSchema =
  ContentRecordIdInputSchema.extend({
    field: z.string().min(1),
    locale: z.string().min(2),
    value: z.string(),
    dryRun: z.boolean().default(true),
  });

export const HostGraphPreviewInputSchema = z.object({
  url: z.string().min(1),
  language: z.string().min(2).default("en"),
  externalModule: z.string().optional(),
  targetText: z.string().optional(),
  widgetId: z.string().optional(),
});

export type IContentEntityKey = z.infer<typeof ContentEntityKeySchema>;
export type IContentFindInput = z.infer<typeof ContentFindInputSchema>;
export type IContentCountInput = z.infer<typeof ContentCountInputSchema>;
export type IContentGetByIdInput = z.infer<typeof ContentGetByIdInputSchema>;
export type IContentCreateInput = z.infer<typeof ContentCreateInputSchema>;
export type IContentUpdateInput = z.infer<typeof ContentUpdateInputSchema>;
export type IContentModelFindInput = z.infer<
  typeof ContentModelFindInputSchema
>;
export type IContentModelCountInput = z.infer<
  typeof ContentModelCountInputSchema
>;
export type IContentModelGetByIdInput = z.infer<
  typeof ContentModelGetByIdInputSchema
>;
export type IContentModelCreateInput = z.infer<
  typeof ContentModelCreateInputSchema
>;
export type IContentModelUpdateInput = z.infer<
  typeof ContentModelUpdateInputSchema
>;
export type IContentRelationFindInput = z.infer<
  typeof ContentRelationFindInputSchema
>;
export type IContentRelationCountInput = z.infer<
  typeof ContentRelationCountInputSchema
>;
export type IContentRelationGetByIdInput = z.infer<
  typeof ContentRelationGetByIdInputSchema
>;
export type IContentRelationCreateInput = z.infer<
  typeof ContentRelationCreateInputSchema
>;
export type IContentRelationUpdateInput = z.infer<
  typeof ContentRelationUpdateInputSchema
>;
export type IContentDeleteApplyInput = z.infer<
  typeof ContentDeleteApplyInputSchema
>;
export type ILocalizedFieldUpdateInput = z.infer<
  typeof LocalizedFieldUpdateInputSchema
>;
export type IHostGraphPreviewInput = z.infer<
  typeof HostGraphPreviewInputSchema
>;
