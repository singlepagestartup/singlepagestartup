import { z } from "zod";
import {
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

export interface IPublicationUpdateInput extends IArticleContentInput {
  visibility: IPublicationSummary["visibility"];
  productId?: string | null;
}

export interface IPublicationCreateInput extends IPublicationUpdateInput {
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

const fields = {
  ...content,
  visibility: z.enum(["public", "private"]),
  productId: uuid.nullable().optional(),
};

function parseContent(
  input: Record<string, unknown>,
  context: z.RefinementCtx,
) {
  try {
    return parseArticleContent(input);
  } catch {
    context.addIssue({ code: "custom", message: "Invalid Article content" });
    return z.NEVER;
  }
}

export const publicationUpdateSchema = z
  .strictObject(fields)
  .transform(({ visibility, productId, ...text }, context) => ({
    ...parseContent(text, context),
    visibility,
    productId,
  }));

export const publicationCreateSchema = z
  .strictObject({ ...fields, requestId: uuid })
  .transform(({ requestId, ...input }, context) => ({
    ...parseContent(input, context),
    requestId,
    visibility: input.visibility,
    productId: input.productId,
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
