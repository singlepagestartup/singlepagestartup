import { internationalization } from "@sps/shared-configuration";
import { saveLanguageContext } from "@sps/shared-utils";
import type {
  IContentFields,
  IContentModelVariant,
  IContentRecord,
} from "@sps/shared-backend-api";
import type {
  IPageContentBlock,
  IPageContentHeading,
  IPageContentLink,
} from "@sps/host/models/page/sdk/model";

export function notFound(): never {
  throw new Error("Not Found error. Public page content not found");
}

export function inaccessible(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  );
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

export function record(value: unknown): IContentRecord | undefined {
  const row = object(value);
  if (typeof row?.id === "string" && typeof row.variant === "string") {
    return row as IContentRecord;
  }
  return undefined;
}

export function isPublic(row: IContentRecord, variants: readonly string[]) {
  return variants.includes(row.variant) && isVisible(row);
}

function isVisible(row: IContentRecord) {
  return (
    !/(?:^|[-_])(?:hidden|draft|noindex|private|admin|restricted|session|secret)(?:$|[-_])/i.test(
      row.variant,
    ) &&
    row.hidden !== true &&
    row.draft !== true &&
    row.noindex !== true &&
    row.private !== true &&
    row.published !== false
  );
}

export function variantOf(
  row: IContentRecord,
  variants: Readonly<Record<string, IContentModelVariant>>,
) {
  if (!Object.hasOwn(variants, row.variant) || !isVisible(row)) {
    return;
  }
  const variant = variants[row.variant];
  if (!variant.visible || variant.visible(row)) {
    return variant;
  }
  return undefined;
}

export function projection(
  variant: IContentModelVariant,
  view: string | undefined,
) {
  if (!view) {
    return variant.fields;
  }
  if (view === "card" || view === "link") {
    return variant[view];
  }
  if (variant.views && Object.hasOwn(variant.views, view)) {
    return variant.views[view];
  }
  return undefined;
}

function fieldValue(row: IContentRecord, field: string) {
  if (
    /^[a-z][a-zA-Z0-9]{0,63}$/.test(field) &&
    !/admin|secret|private|internal|password|credential|digest|token|metadata|authorization/i.test(
      field,
    ) &&
    Object.hasOwn(row, field)
  ) {
    return row[field];
  }
  return undefined;
}

function safeHref(value: unknown): string | undefined {
  if (
    typeof value !== "string" ||
    !value ||
    /[\s\u0000-\u0020\u007f\\]/u.test(value) ||
    value.startsWith("//")
  ) {
    return;
  }
  try {
    const url = new URL(value, "https://relative.invalid");
    if (
      ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    ) {
      return value;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function buttonHref(value: unknown, language: string) {
  const href = safeHref(value);
  if (
    !href ||
    !href.startsWith("/") ||
    internationalization.languages.some(
      ({ code }) => href.split(/[/?#]/)[1] === code,
    )
  ) {
    return href;
  }
  return saveLanguageContext(href, language, internationalization.languages);
}

function localized(value: unknown, language: string): unknown {
  const fields = object(value);
  if (!fields || typeof fields.type === "string") {
    return value;
  }
  return (
    fields[language] ||
    fields.en ||
    fields[internationalization.defaultLanguage.code]
  );
}

interface ITextBudget {
  use(characters?: number): void;
}

function readValue(value: unknown, budget: ITextBudget): unknown {
  if (typeof value !== "string") {
    return value;
  }
  budget.use(value.length);
  const text = value.trim();
  if (text.startsWith("{") || text.startsWith("[")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function childNodes(node: Record<string, unknown>) {
  return Array.isArray(node.content) ? node.content : [];
}

function inline(
  value: unknown,
  budget: ITextBudget,
): { text: string; links: IPageContentLink[] } {
  budget.use();
  const node = object(value);
  if (node?.type === "hardBreak") {
    return { text: "\n", links: [] };
  }
  if (node?.type === "text" && typeof node.text === "string") {
    budget.use(node.text.length);
    const marks = Array.isArray(node.marks) ? node.marks : [];
    const links: IPageContentLink[] = [];
    for (const markValue of marks) {
      budget.use();
      const mark = object(markValue);
      if (mark?.type === "link") {
        const href = safeHref(object(mark.attrs)?.href);
        if (href && node.text.trim()) {
          budget.use(href.length);
          links.push({ type: "link", text: node.text.trim(), href });
          break;
        }
      }
    }
    return { text: node.text, links };
  }
  return { text: "", links: [] };
}

function headingLevel(value: unknown): IPageContentHeading["level"] {
  const level = Number(value);
  if (Number.isInteger(level) && level >= 1 && level <= 6) {
    return level as IPageContentHeading["level"];
  }
  return 2;
}

function richText(
  value: unknown,
  budget: ITextBudget,
  level?: IPageContentHeading["level"],
  depth = 0,
): IPageContentBlock[] {
  if (depth > 32) {
    throw new Error("Public page rich text exceeds the depth limit");
  }
  budget.use();
  if (typeof value === "string" && value.trim()) {
    budget.use(value.length);
    return [
      level
        ? { type: "heading", level, text: value }
        : { type: "paragraph", text: value },
    ];
  }
  if (Array.isArray(value)) {
    return value.flatMap((child: unknown) =>
      richText(child, budget, level, depth + 1),
    );
  }
  const node = object(value);
  switch (node?.type) {
    case "doc":
    case "listItem":
    case "blockquote":
      return richText(childNodes(node), budget, level, depth + 1);
    case "bulletList":
    case "orderedList": {
      const items = childNodes(node)
        .filter((child: unknown) => {
          budget.use();
          return object(child)?.type === "listItem";
        })
        .map((child: unknown) => richText(child, budget, undefined, depth + 1))
        .filter((item) => item.length > 0);
      return items.length
        ? [{ type: "list", ordered: node.type === "orderedList", items }]
        : [];
    }
    case "paragraph":
    case "heading":
    case "codeBlock":
    case "text": {
      const children = node.type === "text" ? [node] : childNodes(node);
      const fragments = children.map((child: unknown) => inline(child, budget));
      const text = fragments
        .map((fragment) => fragment.text)
        .join("")
        .trim();
      if (!text) {
        return [];
      }
      const heading =
        node.type === "heading"
          ? headingLevel(object(node.attrs)?.level)
          : level;
      const block: IPageContentBlock = heading
        ? { type: "heading", level: heading, text }
        : { type: "paragraph", text };
      return [block, ...fragments.flatMap((fragment) => fragment.links)];
    }
    default:
      return [];
  }
}

export function recordBlocks(
  row: IContentRecord,
  fields: IContentFields | undefined,
  language: string,
  budget: ITextBudget,
  linkPath?: string,
): IPageContentBlock[] {
  if (!fields) {
    return [];
  }
  if (fields.action) {
    const config = fields.action === true ? {} : fields.action;
    const value = localized(
      fieldValue(row, config.hrefField ?? "url"),
      language,
    );
    const href =
      config.localize === false ? safeHref(value) : buttonHref(value, language);
    const title = localized(
      fieldValue(row, config.titleField ?? "title"),
      language,
    );
    if (!href || typeof title !== "string" || !title.trim()) {
      return [];
    }
    budget.use(href.length + title.length);
    return [{ type: "link", text: title.trim(), href }];
  }
  const blocks: IPageContentBlock[] = [];
  if (fields.title) {
    const value = readValue(
      localized(fieldValue(row, fields.titleField ?? "title"), language),
      budget,
    );
    const heading = richText(value, budget, fields.title);
    if (!heading.length && fields.titleFallbackField) {
      const backup = readValue(
        localized(fieldValue(row, fields.titleFallbackField), language),
        budget,
      );
      heading.push(...richText(backup, budget, fields.title));
    }
    blocks.push(...heading);
  }
  const status = localized(fields.status, language);
  if (typeof status === "string" && status.trim()) {
    budget.use(status.length);
    blocks.push({ type: "paragraph", text: status });
  }
  for (const field of fields.paragraphs ?? []) {
    const value = readValue(
      localized(fieldValue(row, field), language),
      budget,
    );
    blocks.push(...richText(value, budget));
  }
  if (fields.link) {
    const href = recordLink(
      linkPath ?? fields.link.path,
      fieldValue(row, fields.link.segmentField ?? "slug"),
      language,
    );
    let title = localized(
      fieldValue(row, fields.link.titleField ?? "title"),
      language,
    );
    if (
      !(typeof title === "string" && title.trim()) &&
      fields.link.titleFallbackField
    ) {
      title = localized(
        fieldValue(row, fields.link.titleFallbackField),
        language,
      );
    }
    if (href && typeof title === "string" && title.trim()) {
      budget.use(title.length + href.length);
      blocks.push({ type: "link", text: title.trim(), href });
    }
  }
  return blocks;
}

function recordLink(path: string, segment: unknown, language: string) {
  if (
    !path.startsWith("/") ||
    /[?#]/u.test(path) ||
    !safeHref(path) ||
    typeof segment !== "string" ||
    !segment ||
    segment.length > 255 ||
    segment === "." ||
    segment === ".."
  ) {
    return;
  }
  try {
    return buttonHref(
      path.replace(/\/$/u, "") + "/" + encodeURIComponent(segment),
      language,
    );
  } catch {
    return undefined;
  }
}

export function relationOrder(a: IContentRecord, b: IContentRecord) {
  return (
    Number(a.orderIndex) - Number(b.orderIndex) || a.id.localeCompare(b.id)
  );
}
