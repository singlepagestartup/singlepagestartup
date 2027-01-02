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
  parseArticleTextPatch,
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
  websiteBuilderModuleWidgetId: string;
  visibility: "public" | "private";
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
  widgets: IPublicationWidget[];
  privateFiles: IPublicationFile[];
}

export interface IPublicationWorkspace {
  profiles: IPublicationProfile[];
  articles: IPublicationSummary[];
  article: IPublicationDetail | null;
}

export interface IArticleUpdateInput extends Partial<IArticleContentInput> {
  slug?: string;
  seo?: IPublicationSeo;
  status?: "draft" | "published";
}
export interface IAuthorArticleCreateInput extends IArticleContentInput {
  requestId: string;
}

export interface IPublicationWidgetUpdateInput {
  caption?: Partial<TLocalizedText>;
  title?: IArticleContentInput["title"];
  description?: IArticleContentInput["description"];
  /** Omit to keep the current material, or send null to remove it. */
  material?: IPublicationMaterial | null;
}

export interface IPublicationWidgetInput extends IPublicationWidgetUpdateInput {
  title: IArticleContentInput["title"];
  description: IArticleContentInput["description"];
  orderIndex: number;
  visibility: "public" | "private";
}

export type IPublicationCoverInput =
  { coverUploadId: string | null } | { fileStorageModuleFileId: string };
export interface IPublicationProductsInput {
  productIds: string[];
}
export interface IPublicationWidgetOrderInput {
  orderedPlacementIds: string[];
}
export interface IPublicationWidgetVisibilityInput {
  visibility: "public" | "private";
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

const uuid = z.uuid().toLowerCase();
export const publicationOrderIndexSchema = z.int().min(0).max(2147483647);

const content = {
  title: z.unknown(),
  subtitle: z.unknown().optional(),
  description: z.unknown(),
};

export const publicationProductLimit = 100;

export const publicationSlugSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/),
});
const articleSeo = z.strictObject({
  title: materialText(500).optional(),
  description: materialText(2000).optional(),
});
export const publicationCoverSchema = z.union([
  z.strictObject({ coverUploadId: uuid.nullable() }),
  z.strictObject({ fileStorageModuleFileId: uuid }),
]);
export const publicationProductsSchema = z.strictObject({
  productIds: z
    .array(uuid)
    .max(publicationProductLimit)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Duplicate access products",
    ),
});
export const publicationWidgetOrderSchema = z.strictObject({
  orderedPlacementIds: z
    .array(uuid)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate placements"),
});
const audience = z.enum(["public", "private"]);
export const publicationWidgetVisibilitySchema = z.strictObject({
  visibility: audience,
});

function parseContent(
  input: Record<string, unknown>,
  context: z.RefinementCtx,
) {
  try {
    return parseArticleContent({ ...input, hidden: true }, true);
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

export const articleUpdateSchema = z
  .strictObject({
    title: content.title.optional(),
    subtitle: content.subtitle,
    description: content.description.optional(),
    slug: publicationSlugSchema.shape.slug.optional(),
    seo: articleSeo.optional(),
    status: z.enum(["draft", "published"]).optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "Provide an article field",
  )
  .transform(({ slug, seo, status, ...text }, context): IArticleUpdateInput => {
    try {
      return {
        ...parseArticleTextPatch(text),
        ...(slug !== undefined && { slug }),
        ...(seo !== undefined && { seo }),
        ...(status !== undefined && { status }),
      };
    } catch (error) {
      return contentIssue(error, context);
    }
  });
export const articleFieldsSchema = z
  .strictObject(content)
  .transform(parseContent);
export const authorArticleCreateSchema = z
  .strictObject({ ...content, requestId: uuid })
  .transform(({ requestId, ...input }, context) => ({
    ...parseContent(input, context),
    requestId,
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
        .array(
          z.strictObject({
            fileStorageModuleFileId: uuid,
            description: materialText(300).optional(),
          }),
        )
        .min(1)
        .max(limits.items)
        .refine(
          (items) =>
            new Set(items.map((item) => item.fileStorageModuleFileId)).size ===
            items.length,
          "Each photo in the block must reference a distinct file",
        ),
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

const widgetFields = z.strictObject({
  title: content.title.optional(),
  description: content.description.optional(),
  caption: z
    .strictObject({
      ru: z.string().max(300).optional(),
      en: z.string().max(300).optional(),
    })
    .optional(),

  material: publicationMaterialSchema.nullable().optional(),
});
function widgetContent<T extends z.infer<typeof widgetFields>>(
  { title, description, ...fields }: T,
  context: z.RefinementCtx,
) {
  try {
    return { ...parseArticleWidgetText({ title, description }), ...fields };
  } catch (error) {
    return contentIssue(error, context);
  }
}
export const publicationWidgetSchema = widgetFields
  .extend({ orderIndex: publicationOrderIndexSchema, visibility: audience })
  .transform(widgetContent);
export const publicationWidgetUpdateSchema = widgetFields
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "Provide a widget field",
  )
  .transform((input, context): IPublicationWidgetUpdateInput => {
    const { title, description, ...fields } = widgetContent(input, context);
    return {
      ...fields,
      ...(input.title !== undefined && { title }),
      ...(input.description !== undefined && { description }),
    };
  });
