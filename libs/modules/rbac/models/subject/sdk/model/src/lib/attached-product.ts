import { z } from "zod";

export const attachedProductReferenceSchema = z.strictObject({
  storeId: z.uuid(),
  productId: z.uuid(),
  offerId: z.uuid(),
});

export interface IAttachedProductReference extends z.infer<
  typeof attachedProductReferenceSchema
> {}

const productText = z.record(z.string(), z.string());

export const attachedProductDraftSchema = attachedProductReferenceSchema.extend(
  {
    title: productText,
    configurationKey: z.string().optional(),
  },
);

export interface IAttachedProductDraft extends z.infer<
  typeof attachedProductDraftSchema
> {}

export const attachedProductSchema = attachedProductDraftSchema.extend({
  slug: z.string(),
  sku: z.string(),
  kind: z.string(),
  type: z.string(),
  attributes: z
    .array(
      z.strictObject({
        title: productText,
        value: z.union([productText, z.string(), z.boolean()]),
      }),
    )
    .optional(),
  singleUnitPerOrder: z.literal(true).optional(),
  shortDescription: productText.optional(),
  description: productText.optional(),
  pricingLabel: productText.optional(),
  order: z.boolean(),
});

export interface IAttachedProduct extends z.infer<
  typeof attachedProductSchema
> {}

// This storage address is shared with already-open product consultation links.
export function attachedProductDraftKey(
  subjectId: string,
  chatId: string,
  threadId: string,
  entryId: string,
) {
  return `sps:question-product:${subjectId}:${chatId}:${threadId}:${entryId}`;
}
