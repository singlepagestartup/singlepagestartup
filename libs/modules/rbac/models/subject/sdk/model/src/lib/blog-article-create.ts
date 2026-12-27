import { z } from "zod";
import type { IModel as IArticle } from "@sps/blog/models/article/sdk/model";
import {
  publicPublicationImageId,
  publicPublicationDownloadId,
  publicPublicationVideoId,
  publicationDraftImageId,
} from "@sps/file-storage/models/file/sdk/model";
import {
  isExternalArticleLink,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";
import type { IAuthorSummary } from "@sps/social/models/profile/sdk/model";
export interface IArticleContentInput {
  title: Partial<Record<"en" | "ru", string>>;
  subtitle?: Partial<Record<"en" | "ru", string>>;
  description: Partial<Record<"en" | "ru", string>>;
}
export interface IArticleCreateInput extends IArticleContentInput {
  requestId: string;
  categoryId?: string;
}
export interface IArticleCreateResult {
  article: IArticle;
  author: IAuthorSummary;
}
const uuid = z.uuid();
type TContentIssue =
  | "required"
  | "too-long"
  | "too-many-files"
  | "invalid-link"
  | "invalid-content";

export class ArticleContentError extends Error {
  constructor(
    message: string,
    readonly reason: TContentIssue,
    readonly path: string[] = [],
  ) {
    super(`Validation error. ${message}`);
  }
}

function invalid(
  message: string,
  reason: TContentIssue = "invalid-content",
): never {
  throw new ArticleContentError(message, reason);
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function exact(value: Record<string, unknown>, fields: string[]) {
  if (Object.keys(value).some((key) => !fields.includes(key)))
    invalid("Unsupported Article data field");
}
function richText(
  value: string,
  subtitle: boolean,
  publicationMedia = false,
  protectedBlocks = false,
): string {
  if (value.length > (subtitle ? 20000 : 100000))
    invalid("Article text is too large", "too-long");
  let document: unknown;
  try {
    document = JSON.parse(value);
  } catch {
    invalid("Article rich text must be serialized TipTap JSON");
  }
  let nodes = 0;
  let visible = "";
  let hasMedia = false;
  const positions = new Set<number>();
  const visit = (node: unknown, depth: number) => {
    if (++nodes > 5000 || depth > 20 || !record(node))
      invalid("Invalid or excessive Article rich text");
    exact(node, ["type", "content", "text", "marks", "attrs"]);
    if (
      ![
        "doc",
        "paragraph",
        "text",
        "heading",
        "bulletList",
        "orderedList",
        "listItem",
        "blockquote",
        "codeBlock",
        "hardBreak",
        "horizontalRule",
      ].includes(String(node.type)) &&
      !(
        publicationMedia &&
        (node.type === "download" ||
          node.type === "protectedBlock" ||
          node.type === "image" ||
          node.type === "video" ||
          node.type === "slider")
      )
    )
      invalid("Unsupported Article rich text node");
    if (depth === 0 && node.type !== "doc")
      invalid("Article rich text must be a document");
    if (node.type === "doc" && depth !== 0)
      invalid("Nested rich text documents are unsupported");
    if (
      node.type === "download" ||
      node.type === "protectedBlock" ||
      node.type === "image" ||
      node.type === "video" ||
      node.type === "slider"
    ) {
      if (
        depth !== 1 ||
        !record(node.attrs) ||
        node.text !== undefined ||
        node.content !== undefined ||
        node.marks !== undefined
      ) {
        invalid("Media must be standalone blocks in the publication body");
      }
      if (node.type === "protectedBlock") {
        exact(node.attrs, ["orderIndex"]);
        const index = node.attrs.orderIndex;
        if (
          typeof index !== "number" ||
          !Number.isInteger(index) ||
          index < 0 ||
          index > 2147483647 ||
          !protectedBlocks ||
          positions.has(index)
        ) {
          invalid("Invalid publication block position");
        }
        positions.add(index);
        hasMedia = true;
        return;
      }
      if (node.type === "download") {
        exact(node.attrs, ["src", "name"]);
        const { src, name } = node.attrs;
        if (
          typeof src !== "string" ||
          (!publicPublicationDownloadId(src) &&
            !publicationDraftImageId(src)) ||
          typeof name !== "string" ||
          !name.trim() ||
          name.length > 180 ||
          /[\x00-\x1f\x7f/\\]/.test(name)
        ) {
          invalid("Invalid publication download");
        }
        hasMedia = true;
        return;
      }
      if (node.type === "slider") {
        exact(node.attrs, ["id", "photos"]);
        const { id, photos } = node.attrs;
        if (
          (id != null && !uuid.safeParse(id).success) ||
          !Array.isArray(photos) ||
          !photos.length ||
          new Set(photos).size !== photos.length ||
          photos.some(
            (src) =>
              typeof src !== "string" ||
              (!publicationDraftImageId(src) && !publicPublicationImageId(src)),
          )
        ) {
          invalid(
            "Select distinct photos from this publication for the carousel",
          );
        }
        hasMedia = true;
        return;
      }
      const { src, alt } = node.attrs;
      if (node.type === "video") {
        exact(node.attrs, ["src"]);
        if (
          typeof src !== "string" ||
          (!publicationDraftImageId(src) && !publicPublicationVideoId(src))
        ) {
          invalid("Select a video from this publication");
        }
        hasMedia = true;
        return;
      }
      exact(node.attrs, ["src", "alt"]);
      if (
        typeof src !== "string" ||
        (!publicationDraftImageId(src) && !publicPublicationImageId(src))
      ) {
        invalid("Select a photo from this publication");
      }
      if (
        typeof alt !== "string" ||
        alt.length > 300 ||
        /[\u0000-\u001f\u007f]/.test(alt)
      ) {
        invalid("Invalid publication photo description");
      }
      hasMedia = true;
      return;
    }
    if (node.text !== undefined) {
      if (node.type !== "text" || typeof node.text !== "string")
        invalid("Invalid Article text node");
      visible += node.text;
    }
    if (node.attrs !== undefined) {
      if (!record(node.attrs)) invalid("Invalid Article node attributes");
      const attributes = node.attrs;
      if (node.type === "doc" && publicationMedia) {
        exact(attributes, ["textBlockStarts", "missingTextBlocks"]);
        const missing = attributes.missingTextBlocks;
        if (
          missing !== undefined &&
          (!Array.isArray(missing) ||
            missing.length > 2000 ||
            missing.some(
              (index, i) =>
                !Number.isSafeInteger(index) ||
                index < 0 ||
                index >
                  (Array.isArray(node.content) ? node.content.length : 0) + i ||
                (i > 0 && index <= missing[i - 1]),
            ))
        )
          invalid("Invalid translation positions");
        const starts = attributes.textBlockStarts;
        const length = Array.isArray(node.content) ? node.content.length : 0;
        if (
          starts !== undefined &&
          (!Array.isArray(starts) ||
            starts.some(
              (index, i) =>
                !Number.isSafeInteger(index) ||
                index <= 0 ||
                index >= length ||
                (i > 0 && index <= starts[i - 1]),
            ))
        )
          invalid("Invalid publication text block boundaries");
      } else if (node.type === "heading") {
        exact(attributes, ["level"]);
        if (
          !Number.isInteger(attributes.level) ||
          Number(attributes.level) < 1 ||
          Number(attributes.level) > 6
        )
          invalid("Invalid heading level");
      } else if (node.type === "orderedList") {
        exact(attributes, ["start", "type"]);
        const type = attributes.type;
        if (
          type !== undefined &&
          type !== null &&
          (typeof type !== "string" ||
            !["1", "a", "A", "i", "I"].includes(type))
        )
          invalid("Invalid ordered list type");
        if (
          !Number.isSafeInteger(attributes.start) ||
          Number(attributes.start) < 1
        )
          invalid("Invalid ordered list start");
      } else if (node.type === "codeBlock") {
        exact(attributes, ["language"]);
        if (
          attributes.language !== null &&
          (typeof attributes.language !== "string" ||
            !/^[a-z0-9_+-]{0,40}$/i.test(attributes.language))
        )
          invalid("Invalid code language");
      } else if (Object.keys(attributes).length)
        invalid("Unsupported Article node attributes");
    }
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks) || node.marks.length > 10)
        invalid("Invalid Article marks");
      for (const mark of node.marks) {
        if (!record(mark)) invalid("Invalid Article mark");
        exact(mark, ["type", "attrs"]);
        if (
          !["bold", "italic", "strike", "underline", "code", "link"].includes(
            String(mark.type),
          )
        )
          invalid("Unsupported Article mark");
        if (mark.type === "link") {
          if (!record(mark.attrs))
            invalid("Invalid Article link", "invalid-link");
          exact(mark.attrs, ["href", "target", "rel", "class", "title"]);
          const href = mark.attrs.href;
          if (
            typeof href !== "string" ||
            !/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href) ||
            /[\u0000-\u0020\u007f]/.test(href)
          )
            invalid("Unsafe Article link", "invalid-link");
          if (
            mark.attrs.target !== undefined &&
            mark.attrs.target !== null &&
            !["_blank", "_self"].includes(String(mark.attrs.target))
          )
            invalid("Unsafe Article link target", "invalid-link");
          const title = mark.attrs.title;
          if (
            title !== undefined &&
            title !== null &&
            (typeof title !== "string" ||
              title.length > 100 ||
              /[<>\u0000-\u001f\u007f]/.test(title))
          )
            invalid("Invalid Article link title", "invalid-link");
          for (const key of ["rel", "class"])
            if (
              mark.attrs[key] !== undefined &&
              mark.attrs[key] !== null &&
              typeof mark.attrs[key] !== "string"
            )
              invalid("Invalid Article link metadata", "invalid-link");
          // Pasting a link also imports the source page's CSS classes and rel.
          // Keep the destination and title, never the source site's styling.
          delete mark.attrs.class;
          if (isExternalArticleLink(href, NEXT_PUBLIC_HOST_SERVICE_URL)) {
            mark.attrs.target = "_blank";
            mark.attrs.rel = "noopener noreferrer nofollow";
          } else {
            delete mark.attrs.target;
            delete mark.attrs.rel;
          }
        } else if (
          mark.attrs !== undefined &&
          (!record(mark.attrs) || Object.keys(mark.attrs).length)
        )
          invalid("Unsupported Article mark attributes");
      }
    }
    if (node.content !== undefined) {
      if (!Array.isArray(node.content) || node.type === "text")
        invalid("Invalid Article node content");
      node.content.forEach((child) => visit(child, depth + 1));
    }
  };
  visit(document, 0);
  if (!visible.trim() && !hasMedia) return "";
  if (subtitle && visible.length > 500)
    invalid("Article summary is too long", "too-long");
  return JSON.stringify(document);
}
function localeMap(
  value: unknown,
  kind: "title" | "subtitle" | "description",
  scope?: "widget" | "publication" | "private-publication",
) {
  if (!record(value)) invalid("Article localized text must be an object");
  exact(value, ["en", "ru"]);
  const result: Partial<Record<"en" | "ru", string>> = {};
  for (const locale of ["en", "ru"] as const) {
    const text = value[locale];
    if (text === undefined || text === "") continue;
    if (typeof text !== "string")
      invalid("Article localized values must be strings");
    const trimmed = text.trim();
    if (!trimmed) continue;
    if (scope === "widget" && trimmed === publicationDivider) {
      result[locale] = publicationDivider;
    } else if (kind === "title") {
      if (trimmed.length > 160 || /[<>\u0000-\u001f]/.test(trimmed))
        throw new ArticleContentError(
          "Invalid Article title",
          "invalid-content",
          [kind, locale],
        );
      result[locale] = trimmed;
    } else {
      try {
        const rich = richText(
          trimmed,
          kind === "subtitle",
          scope === "publication" || scope === "private-publication",
          scope === "private-publication",
        );
        if (rich) result[locale] = rich;
      } catch (error) {
        if (error instanceof ArticleContentError) error.path.push(kind, locale);
        throw error;
      }
    }
  }
  return result;
}

export const publicationDivider = JSON.stringify({
  type: "doc",
  content: [{ type: "horizontalRule" }],
});

export function parseArticleWidgetText({
  title = {},
  description = {},
}: Record<string, unknown>) {
  return {
    title: localeMap(title, "title"),
    description: localeMap(description, "description", "widget"),
  };
}

export function parseArticleContent(
  value: Record<string, unknown>,
  publicationMedia = false,
): IArticleContentInput {
  const title = localeMap(value.title, "title");
  const publicationScope =
    value.visibility === "private" ? "private-publication" : "publication";
  const description = localeMap(
    value.description,
    "description",
    publicationMedia ? publicationScope : undefined,
  );
  const subtitle =
    value.subtitle === undefined ? {} : localeMap(value.subtitle, "subtitle");
  if (!publicationMedia || value.hidden !== true) {
    for (const locale of ["en", "ru"] as const) {
      if (!title[locale] && !description[locale] && !subtitle[locale]) {
        continue;
      }
      if (!title[locale] || !description[locale]) {
        throw new ArticleContentError(
          "A translation needs a title and body",
          "required",
          [title[locale] ? "description" : "title", locale],
        );
      }
    }
  }
  if (!Object.keys(title).length)
    invalid("Article title and body are required", "required");
  return {
    title,
    description,
    ...(Object.keys(subtitle).length ? { subtitle } : {}),
  };
}
export function parseArticleCreateInput(value: unknown): IArticleCreateInput {
  if (!record(value)) invalid("Invalid Article creation payload");
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > 256 * 1024)
    invalid("Article creation payload is too large");
  exact(value, ["requestId", "title", "subtitle", "description", "categoryId"]);
  const requestId = uuid.parse(value.requestId).toLowerCase();
  return {
    requestId,
    ...parseArticleContent(value),
    ...(value.categoryId !== undefined
      ? { categoryId: uuid.parse(value.categoryId).toLowerCase() }
      : {}),
  };
}
export const articleCreateSchema = z.unknown().transform((value, context) => {
  try {
    return parseArticleCreateInput(value);
  } catch {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Invalid Article creation payload",
    });
    return z.NEVER;
  }
});
