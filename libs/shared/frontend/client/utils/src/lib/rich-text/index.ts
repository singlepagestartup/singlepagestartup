export interface IRichTextNode {
  type?: string;
  text?: string;
  attrs?: {
    orderIndex?: number;
    id?: string;
    photos?: string[];
    textBlockStarts?: number[];
    missingTextBlocks?: number[];
    src?: string;
    name?: string;
    level?: number;
    start?: number;
    href?: string;
    alt?: string;
  };
  marks?: { type: string; attrs?: { href?: string } }[];
  content?: IRichTextNode[];
}

const inlineNodeTypes = new Set(["text", "hardBreak", "copyButton"]);
const blockNodeTypes = new Set([
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "image",
  "video",
  "slider",
  "download",
  "protectedBlock",
]);

function isRichTextNode(value: unknown): value is IRichTextNode {
  if (!value || typeof value !== "object") return false;
  const node = value as IRichTextNode;
  if (typeof node.type !== "string") return false;
  if (node.type === "text") return typeof node.text === "string";
  return (
    inlineNodeTypes.has(node.type) ||
    blockNodeTypes.has(node.type) ||
    Array.isArray(node.content)
  );
}

export function readRichTextContent(
  value: string,
): IRichTextNode | IRichTextNode[] | undefined {
  const firstCharacter = value.trimStart()[0];
  if (firstCharacter !== "{" && firstCharacter !== "[") return undefined;

  try {
    const parsed: unknown = JSON.parse(value);
    if (isRichTextNode(parsed)) return parsed;
    return Array.isArray(parsed) && parsed.every(isRichTextNode)
      ? parsed
      : undefined;
  } catch {
    return undefined;
  }
}

function read(value: string): IRichTextNode | undefined {
  const node = readRichTextContent(value);
  return node &&
    !Array.isArray(node) &&
    node.type === "doc" &&
    Array.isArray(node.content)
    ? node
    : undefined;
}
function plain(node: IRichTextNode): string {
  if (node.type === "hardBreak") return "\n";
  if (node.type === "image") return node.attrs?.alt || "";
  if (node.text !== undefined) return node.text;
  const children = (node.content || []).map(plain);
  return children.join(
    ["doc", "bulletList", "orderedList", "listItem"].includes(node.type || "")
      ? "\n\n"
      : "",
  );
}
function markdown(node: IRichTextNode): string {
  if (node.type === "text") {
    return (node.marks || []).reduce((text, mark) => {
      if (mark.type === "bold") return `**${text}**`;
      if (mark.type === "italic") return `_${text}_`;
      if (mark.type === "strike") return `~~${text}~~`;
      if (mark.type === "code") return `\`${text}\``;
      if (
        mark.type === "link" &&
        /^(https?:\/\/|\/|#|mailto:)/i.test(mark.attrs?.href || "")
      )
        return `[${text}](${mark.attrs!.href})`;
      return text;
    }, node.text || "");
  }
  if (node.type === "hardBreak") return "\n";
  if (node.type === "image") return node.attrs?.alt || "";
  if (node.type === "horizontalRule") return "---";
  if (node.type === "codeBlock") return `\`\`\`\n${plain(node)}\n\`\`\``;
  const children = node.content || [];
  if (node.type === "bulletList" || node.type === "orderedList") {
    return children
      .map(
        (item, index) =>
          `${node.type === "bulletList" ? "-" : `${(node.attrs?.start || 1) + index}.`} ${markdown(item).replace(/\n/g, "\n  ")}`,
      )
      .join("\n");
  }
  const text = children
    .map(markdown)
    .join(
      ["doc", "listItem", "blockquote"].includes(node.type || "") ? "\n\n" : "",
    );
  if (node.type === "heading")
    return `${"#".repeat(Math.max(1, Math.min(6, node.attrs?.level || 2)))} ${text}`;
  if (node.type === "blockquote")
    return text
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
  return text;
}
/** CMS fields can contain legacy plain text or the admin editor's TipTap JSON. */
export function getRichTextEditorValue(value: string): string {
  if (!value) return value;
  const saved = readRichTextContent(value);
  if (saved) {
    if (!Array.isArray(saved) && saved.type === "doc") return value;
    const nodes = Array.isArray(saved) ? saved : [saved];
    const content: IRichTextNode[] = [];
    let inline: IRichTextNode[] = [];
    for (const node of nodes) {
      if (node.type && inlineNodeTypes.has(node.type)) {
        inline.push(node);
        continue;
      }
      if (inline.length) content.push({ type: "paragraph", content: inline });
      inline = [];
      content.push(node);
    }
    if (inline.length) content.push({ type: "paragraph", content: inline });
    return JSON.stringify({ type: "doc", content });
  }

  return JSON.stringify({
    type: "doc",
    content: value.split(/\r\n|\n|\r/).map((line) => ({
      type: "paragraph",
      ...(line && { content: [{ type: "text", text: line }] }),
    })),
  });
}

export function readEditorDocument(value?: string): IRichTextNode {
  return value ? JSON.parse(getRichTextEditorValue(value)) : { type: "doc" };
}

const standaloneBlocks = new Set([
  "horizontalRule",
  "image",
  "video",
  "slider",
  "download",
  "protectedBlock",
]);

function isTextNode(node?: IRichTextNode) {
  return !!node?.type && !standaloneBlocks.has(node.type);
}

// Older articles have no explicit boundaries between adjacent text blocks.
// Keep each uninterrupted run together, including lists and blank lines.
export function readPublicationBlocks(value?: string) {
  const { content = [], attrs } = readEditorDocument(value);
  const starts = new Set(
    Array.isArray(attrs?.textBlockStarts) ? attrs.textBlockStarts : [],
  );
  const groups: IRichTextNode[][] = [];
  for (const [index, node] of content.entries()) {
    const previous = groups.at(-1);
    if (
      previous &&
      !starts.has(index) &&
      isTextNode(previous[0]) &&
      isTextNode(node)
    ) {
      previous.push(node);
    } else {
      groups.push([node]);
    }
  }
  // A missing translation occupies an editor slot, never a blank paragraph in the reader.
  if (Array.isArray(attrs?.missingTextBlocks)) {
    for (const index of attrs.missingTextBlocks) {
      if (Number.isSafeInteger(index) && index >= 0 && index <= groups.length)
        groups.splice(index, 0, []);
    }
  }
  return groups;
}

// Keep the document flat for readers and mark only otherwise ambiguous boundaries.
export function serializePublicationBlocks(groups: IRichTextNode[][]) {
  const content: IRichTextNode[] = [];
  const textBlockStarts: number[] = [];
  const missingTextBlocks: number[] = [];
  for (const [index, group] of groups.entries()) {
    if (!group.length) {
      missingTextBlocks.push(index);
      continue;
    }
    if (isTextNode(group[0]) && isTextNode(content.at(-1)))
      textBlockStarts.push(content.length);
    content.push(...group);
  }
  return JSON.stringify({
    type: "doc",
    ...((textBlockStarts.length || missingTextBlocks.length) && {
      attrs: {
        ...(textBlockStarts.length && { textBlockStarts }),
        ...(missingTextBlocks.length && { missingTextBlocks }),
      },
    }),
    content,
  });
}

export function getRichTextPlainText(value: string | undefined): string {
  if (!value) return "";
  const node = read(value);
  return node ? plain(node) : value;
}
export function getRichTextMarkdown(value: string | undefined): string {
  if (!value) return "";
  const node = read(value);
  return node ? markdown(node) : value;
}
