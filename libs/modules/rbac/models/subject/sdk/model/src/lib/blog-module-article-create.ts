import { z } from "zod";
import type { IModel as IArticle } from "@sps/blog/models/article/sdk/model";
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
function richText(value: string, subtitle: boolean, teaser = false): string {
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
      ].includes(String(node.type)) ||
      (teaser && node.type === "horizontalRule")
    )
      invalid("Unsupported Article rich text node");
    if (depth === 0 && node.type !== "doc")
      invalid("Article rich text must be a document");
    if (node.type === "doc" && depth !== 0)
      invalid("Nested rich text documents are unsupported");
    if (node.text !== undefined) {
      if (node.type !== "text" || typeof node.text !== "string")
        invalid("Invalid Article text node");
      visible += node.text;
    }
    if (node.attrs !== undefined) {
      if (!record(node.attrs)) invalid("Invalid Article node attributes");
      const attributes = node.attrs;
      if (node.type === "heading") {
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
  if (!visible.trim()) return "";
  if (subtitle && visible.length > 500)
    invalid("Article summary is too long", "too-long");
  return JSON.stringify(document);
}
function localeMap(
  value: unknown,
  kind: "title" | "subtitle" | "description",
  scope?: "widget" | "authorArticle",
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
    if (scope === "widget" && trimmed === articleDivider) {
      result[locale] = articleDivider;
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
          scope === "authorArticle",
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

export const articleDivider = JSON.stringify({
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

export function parseArticleTextPatch(value: Record<string, unknown>) {
  const fields: Partial<IArticleContentInput> = {};
  if (value.title !== undefined) {
    fields.title = localeMap(value.title, "title");
    if (!Object.keys(fields.title).length)
      invalid("Article title is required", "required");
  }
  if (value.subtitle !== undefined)
    fields.subtitle = localeMap(value.subtitle, "subtitle");
  if (value.description !== undefined)
    fields.description = localeMap(
      value.description,
      "description",
      "authorArticle",
    );
  return fields;
}

export function parseArticleContent(
  value: Record<string, unknown>,
  authorArticle = false,
): IArticleContentInput {
  const title = localeMap(value.title, "title");
  const description = localeMap(
    value.description,
    "description",
    authorArticle ? "authorArticle" : undefined,
  );
  const subtitle =
    value.subtitle === undefined ? {} : localeMap(value.subtitle, "subtitle");
  if (!authorArticle || value.hidden !== true) {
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
