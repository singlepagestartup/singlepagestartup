import {
  publicationImageFileLimits,
  publicationVideoMaxBytes,
} from "@sps/file-storage/models/file/sdk/model";
import {
  publicationMaterialInput,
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
  variant: string;
  visibility: "public" | "private";
  productIds: string[];
  /** Legacy projection for articles with a single product. */
  productId: string | null;
  updatedAt: string;
}

export interface IPublicationWidget {
  caption?: Partial<TLocalizedText>;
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
  purpose?: "attachment" | "material" | "download";
}

export interface IPublicationSeo {
  title?: Partial<TLocalizedText>;
  description?: Partial<TLocalizedText>;
}

export interface IPublicationDetail extends IPublicationSummary {
  cover?: string;
  seo?: IPublicationSeo;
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
  slug?: string;
  seo?: IPublicationSeo;
  /** A new multipart image ID, null to detach, omitted to preserve. */
  coverUploadId?: string | null;
  /** Omit to keep the current publication status on update. */
  hidden?: boolean;
  visibility: IPublicationSummary["visibility"];
  /** Omit to keep the current set or send [] for owner-only access. */
  productIds?: string[];
  /** @deprecated Use productIds. */
  productId?: string | null;
}

export interface IPublicationUpdateInput extends IPublicationFields {
  /** Private continuation placement IDs to remove from this article. */
  removedPlacementIds?: string[];
  /** Final order of all surviving private continuation placements. */
  orderedPlacementIds?: string[];
}

export interface IPublicationCreateInput extends IPublicationFields {
  requestId: string;
}

export interface IPublicationWidgetInput {
  caption?: Partial<TLocalizedText>;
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
  purpose?: "attachment" | "material" | "download";
}

export const publicationMediaFields = {
  image: "inlineImage",
  video: "inlineVideo",
  download: "inlineDownload",
} as const;

export type TPublicationMediaKind = keyof typeof publicationMediaFields;

export interface IPublicationInlineImageInput {
  /** Existing photo uploads omit the kind. */
  kind?: TPublicationMediaKind;
  id: string;
  file: File;
}

export const publicationInlineImageLimits = {
  ...publicationImageFileLimits,
  maxCount: 6,
  maxTotalBytes: 24 * 1024 * 1024,
  maxVideoBytes: publicationVideoMaxBytes,
  maxMediaBytes: publicationVideoMaxBytes,
} as const;

function mapPublicationInlineMediaSources(
  description: IArticleContentInput["description"],
  map: (src: string, kind: TPublicationMediaKind) => string,
) {
  const localized: IArticleContentInput["description"] = { ...description };
  for (const language of ["en", "ru"] as const) {
    const text = description[language];
    if (!text) {
      continue;
    }
    let document: {
      content?: Array<{
        type?: string;
        attrs?: { src?: string; photos?: string[] };
      }>;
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
      if (
        (block?.type === "download" ||
          block?.type === "image" ||
          block?.type === "video") &&
        typeof block.attrs?.src === "string"
      ) {
        const src = map(block.attrs.src, block.type);
        changed ||= block.attrs.src !== src;
        block.attrs.src = src;
      } else if (
        block?.type === "slider" &&
        Array.isArray(block.attrs?.photos)
      ) {
        block.attrs.photos = block.attrs.photos.map((src) => {
          const resolved = map(src, "image");
          changed ||= resolved !== src;
          return resolved;
        });
      }
    }
    if (changed) {
      localized[language] = JSON.stringify(document);
    }
  }
  return localized;
}

export function publicationInlineMediaSources(
  description: IArticleContentInput["description"],
) {
  const sources = new Map<string, TPublicationMediaKind>();
  mapPublicationInlineMediaSources(description, (src, kind) => {
    if (sources.has(src) && sources.get(src) !== kind) {
      throw new ArticleContentError(
        "A file cannot have multiple display types",
        "invalid-content",
        ["description"],
      );
    }
    sources.set(src, kind);
    return src;
  });
  return sources;
}

export function publicationInlineImageSources(
  description: IArticleContentInput["description"],
) {
  return [...publicationInlineMediaSources(description)]
    .filter(([, kind]) => kind === "image")
    .map(([src]) => src);
}

export function publicationUploadWithinLimits(
  uploads: IPublicationInlineImageInput[],
) {
  let total = 0;
  let photos = 0;
  for (const { kind, file } of uploads) {
    total += file.size;
    if (kind !== "video") photos += file.size;
  }
  return (
    photos <= publicationInlineImageLimits.maxTotalBytes &&
    total <= publicationInlineImageLimits.maxMediaBytes
  );
}

export function resolvePublicationInlineImageSources(
  description: IArticleContentInput["description"],
  sources: ReadonlyMap<string, string>,
) {
  return mapPublicationInlineMediaSources(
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
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/)
    .optional(),
  seo: z
    .strictObject({
      title: materialText(500).optional(),
      description: materialText(2000).optional(),
    })
    .optional(),
  coverUploadId: uuid.nullable().optional(),
  hidden: z.boolean().optional(),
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
      publicationInlineMediaSources(content.description).size >
      publicationInlineImageLimits.maxCount
    ) {
      throw new ArticleContentError(
        "Too many publication photos or videos",
        "too-many-files",
        ["description"],
      );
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
    orderedPlacementIds: z
      .array(uuid)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate placements")
      .optional(),
  })
  .superRefine(validateAudience)
  .transform(
    (
      {
        hidden,
        visibility,
        productId,
        productIds,
        removedPlacementIds,
        orderedPlacementIds,
        slug,
        seo,
        coverUploadId,
        ...text
      },
      context,
    ) => ({
      ...parseContent({ ...text, hidden, visibility }, context),
      hidden,
      slug,
      seo,
      coverUploadId,
      visibility,
      productId,
      productIds,
      removedPlacementIds,
      orderedPlacementIds,
    }),
  );

export const publicationCreateSchema = z
  .strictObject({ ...fields, requestId: uuid })
  .superRefine(validateAudience)
  .transform(({ requestId, ...input }, context) => ({
    ...parseContent(input, context),
    requestId,
    slug: input.slug,
    seo: input.seo,
    coverUploadId: input.coverUploadId,
    hidden: input.hidden,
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

/** Compare the submitted content independently of IDs assigned to saved relations. */
export function samePublicationMaterial(
  saved: IPublicationMaterial | undefined | null,
  draft: IPublicationMaterial | undefined | null,
) {
  if (saved === draft) return true;
  function normalized(material: typeof draft) {
    const input = publicationMaterialInput(material);
    if (!input) return null;
    const parsed = publicationMaterialSchema.safeParse(input);
    return parsed.success ? parsed.data : input;
  }
  return (
    JSON.stringify(normalized(saved)) === JSON.stringify(normalized(draft))
  );
}

export const publicationWidgetSchema = z
  .strictObject({
    title: content.title.optional(),
    description: content.description.optional(),
    placementId: uuid.optional(),
    caption: z
      .strictObject({
        ru: z.string().max(300).optional(),
        en: z.string().max(300).optional(),
      })
      .optional(),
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
