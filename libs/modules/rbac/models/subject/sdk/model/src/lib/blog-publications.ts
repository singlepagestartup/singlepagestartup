import { z } from "zod";
import {
  ArticleContentError,
  parseArticleContent,
  type IArticleContentInput,
} from "./blog-article-create";

type TLocalizedText = Record<"en" | "ru", string>;

export interface IPublicationProfile {
  id: string;
  title: TLocalizedText;
}

export interface IPublicationSummary {
  id: string;
  slug: string;
  title: TLocalizedText;
  subtitle: TLocalizedText;
  visibility: "public" | "private";
  productIds: string[];
  /** Legacy projection for articles with a single product. */
  productId: string | null;
  updatedAt: string;
}

export interface IPublicationWidget {
  placementId: string;
  orderIndex: number;
  title: TLocalizedText;
  description: TLocalizedText;
}

export interface IPublicationFile {
  id: string;
  name: string;
  mimeType: string;
  orderIndex: number;
}

export interface IPublicationDetail extends IPublicationSummary {
  description: TLocalizedText;
  privateWidgets: IPublicationWidget[];
  privateFiles: IPublicationFile[];
}

export interface IPublicationWorkspace {
  profiles: IPublicationProfile[];
  articles: IPublicationSummary[];
  article: IPublicationDetail | null;
}

interface IPublicationFields extends IArticleContentInput {
  visibility: IPublicationSummary["visibility"];
  /** Omit to keep the current set or send [] for owner-only access. */
  productIds?: string[];
  /** @deprecated Use productIds. */
  productId?: string | null;
}

export interface IPublicationUpdateInput extends IPublicationFields {
  /** Private continuation placement IDs to remove from this article. */
  removedPlacementIds?: string[];
}

export interface IPublicationCreateInput extends IPublicationFields {
  requestId: string;
}

export interface IPublicationWidgetInput {
  placementId?: string;
  orderIndex: number;
  title: IArticleContentInput["title"];
  description: IArticleContentInput["description"];
}

export interface IPublicationFileInput {
  file: File;
  orderIndex: number;
}

const uuid = z.uuid().toLowerCase();
export const publicationOrderIndexSchema = z.int().min(0).max(2147483647);

const content = {
  title: z.unknown(),
  subtitle: z.unknown().optional(),
  description: z.unknown(),
};

export const publicationProductLimit = 100;

const fields = {
  ...content,
  visibility: z.enum(["public", "private"]),
  productId: uuid.nullable().optional(),
  productIds: z
    .array(uuid)
    .max(publicationProductLimit)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Duplicate access products",
    )
    .optional(),
};

function parseContent(
  input: Record<string, unknown>,
  context: z.RefinementCtx,
) {
  try {
    return parseArticleContent(input);
  } catch (error) {
    if (!(error instanceof ArticleContentError)) throw error;
    context.addIssue({
      code: "custom",
      path: error.path,
      message: error.message,
      params: { reason: error.reason },
    });
    return z.NEVER;
  }
}

function validateAudience(
  input: Pick<IPublicationUpdateInput, "productId" | "productIds">,
  context: z.RefinementCtx,
) {
  if (input.productId !== undefined && input.productIds !== undefined) {
    context.addIssue({
      code: "custom",
      path: ["productIds"],
      message: "Specify either productIds or productId",
    });
  }
}

export const publicationUpdateSchema = z
  .strictObject({
    ...fields,
    removedPlacementIds: z
      .array(uuid)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate placements")
      .optional(),
  })
  .superRefine(validateAudience)
  .transform(
    (
      { visibility, productId, productIds, removedPlacementIds, ...text },
      context,
    ) => ({
      ...parseContent(text, context),
      visibility,
      productId,
      productIds,
      removedPlacementIds,
    }),
  );

export const publicationCreateSchema = z
  .strictObject({ ...fields, requestId: uuid })
  .superRefine(validateAudience)
  .transform(({ requestId, ...input }, context) => ({
    ...parseContent(input, context),
    requestId,
    visibility: input.visibility,
    productId: input.productId,
    productIds: input.productIds,
  }));

export const publicationWidgetSchema = z
  .strictObject({
    title: content.title,
    description: content.description,
    placementId: uuid.optional(),
    orderIndex: publicationOrderIndexSchema,
  })
  .transform(({ placementId, orderIndex, ...text }, context) => ({
    ...parseContent(text, context),
    placementId,
    orderIndex,
  }));
