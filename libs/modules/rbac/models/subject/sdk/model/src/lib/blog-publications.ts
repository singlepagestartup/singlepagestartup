import { publicationImageFileLimits } from "@sps/file-storage/models/file/sdk/model";
import {
  publicationMaterialLimits as limits,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { z } from "zod";
import {
  ArticleContentError,
  parseArticleContent,
  parseArticleWidgetText,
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
  material?: IPublicationMaterial;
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
  /** Omit to keep the current material, or send null to remove it. */
  material?: IPublicationMaterial | null;
}

export interface IPublicationFileInput {
  file: File;
  orderIndex: number;
}

export interface IPublicationInlineImageInput {
  id: string;
  file: File;
}

export const publicationInlineImageLimits = {
  ...publicationImageFileLimits,
  maxCount: 6,
  maxTotalBytes: 24 * 1024 * 1024,
} as const;

function mapPublicationInlineImageSources(
  description: IArticleContentInput["description"],
  map: (src: string) => string,
) {
  const localized: IArticleContentInput["description"] = { ...description };
  for (const language of ["en", "ru"] as const) {
    const text = description[language];
    if (!text) {
      continue;
    }
    let document: {
      content?: Array<{ type?: string; attrs?: { src?: string } }>;
    };
    try {
      document = JSON.parse(text);
    } catch {
      continue;
    }
    if (!Array.isArray(document?.content)) {
      continue;
    }
    let changed = false;
    for (const block of document.content) {
      if (block?.type === "image" && typeof block.attrs?.src === "string") {
        const src = map(block.attrs.src);
        changed ||= block.attrs.src !== src;
        block.attrs.src = src;
      }
    }
    if (changed) {
      localized[language] = JSON.stringify(document);
    }
  }
  return localized;
}

export function publicationInlineImageSources(
  description: IArticleContentInput["description"],
): string[] {
  const sources = new Set<string>();
  mapPublicationInlineImageSources(description, (src) => {
    sources.add(src);
    return src;
  });
  return [...sources];
}

export function resolvePublicationInlineImageSources(
  description: IArticleContentInput["description"],
  sources: ReadonlyMap<string, string>,
) {
  return mapPublicationInlineImageSources(
    description,
    (src) => sources.get(src) ?? src,
  );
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
    const content = parseArticleContent(input, true);
    if (
      publicationInlineImageSources(content.description).length >
      publicationInlineImageLimits.maxCount
    ) {
      throw new ArticleContentError("Too many publication photos", "too-long", [
        "description",
      ]);
    }
    return content;
  } catch (error) {
    return contentIssue(error, context);
  }
}

function contentIssue(error: unknown, context: z.RefinementCtx) {
  if (!(error instanceof ArticleContentError)) {
    throw error;
  }
  context.addIssue({
    code: "custom",
    path: error.path,
    message: error.message,
    params: { reason: error.reason },
  });
  return z.NEVER;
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

function materialText(limit: number) {
  const text = z.string().trim().max(limit).optional();
  return z.strictObject({ en: text, ru: text }).transform(({ en, ru }) => {
    if (!en && !ru) {
      return undefined;
    }
    return { ...(en ? { en } : {}), ...(ru ? { ru } : {}) };
  });
}

const materialUrl = z
  .string()
  .trim()
  .max(limits.url)
  .refine((value) => {
    if (/[\s\u0000-\u001f\u007f\\]/.test(value)) {
      return false;
    }
    if (/^(?:\/(?!\/)|#)/.test(value)) {
      return true;
    }
    return (
      /^(?:https?:\/\/|mailto:.|tel:.)/i.test(value) && URL.canParse(value)
    );
  }, "Invalid publication material link");

const materialTitle = materialText(limits.title);
const materialButton = z.strictObject({
  title: materialTitle.transform((title, context) => {
    if (title) {
      return title;
    }
    context.addIssue({ code: "custom", message: "Button title is required" });
    return z.NEVER;
  }),
  url: materialUrl,
  fileStorageModuleFileId: uuid.optional(),
});

const materialItemFields = {
  title: materialTitle.optional(),
  description: materialText(limits.description).optional(),
  fileStorageModuleFileId: uuid.optional(),
  buttons: z
    .array(materialButton)
    .max(limits.buttonsPerItem)
    .transform((buttons) => (buttons.length ? buttons : undefined))
    .optional(),
};

const materialSlide = z
  .strictObject({ ...materialItemFields, url: materialUrl.optional() })
  .refine(
    (item) => Object.values(item).some(Boolean),
    "Slide content is required",
  );

const materialFeature = z
  .strictObject(materialItemFields)
  .refine(
    (item) => Object.values(item).some(Boolean),
    "Feature content is required",
  );

const materialLogotype = z
  .strictObject({
    title: materialItemFields.title,
    url: materialUrl.optional(),
    fileStorageModuleFileId: uuid.optional(),
  })
  .refine(
    ({ title, fileStorageModuleFileId }) =>
      Boolean(title || fileStorageModuleFileId),
    "Logotype title or image is required",
  );

export const publicationMaterialSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("slider"),
      items: z.array(materialSlide).min(1).max(limits.items),
    }),
    z.strictObject({
      kind: z.literal("features"),
      items: z.array(materialFeature).min(1).max(limits.items),
    }),
    z.strictObject({
      kind: z.literal("buttons"),
      items: z.array(materialButton).min(1).max(limits.items),
    }),
    z.strictObject({
      kind: z.literal("media"),
      items: z
        .array(z.strictObject({ fileStorageModuleFileId: uuid }))
        .length(1),
    }),
    z.strictObject({
      kind: z.literal("logotype"),
      items: z.array(materialLogotype).length(1),
    }),
  ])
  .superRefine((material, context) => {
    if (material.kind !== "slider" && material.kind !== "features") {
      return;
    }
    const buttons = material.items.reduce(
      (count, item) => count + (item.buttons?.length ?? 0),
      0,
    );
    if (material.items.length + buttons > limits.total) {
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Too many publication material items",
      });
    }
  });

export const publicationWidgetSchema = z
  .strictObject({
    title: content.title.optional(),
    description: content.description.optional(),
    placementId: uuid.optional(),
    orderIndex: publicationOrderIndexSchema,
    material: publicationMaterialSchema.nullable().optional(),
  })
  .transform(
    ({ title, description, ...fields }, context): IPublicationWidgetInput => {
      try {
        return { ...parseArticleWidgetText({ title, description }), ...fields };
      } catch (error) {
        return contentIssue(error, context);
      }
    },
  );
