import { Parser } from "htmlparser2";
import type { IText, ISection } from "./interface";

const nonContent = new Set(["script", "style", "template", "noscript", "head"]);

// Inspect stored HTML without inserting it into a document or producing markup.
function hasArticleContent(html: string): boolean {
  let ignoredDepth = 0;
  let found = false;
  const parser = new Parser({
    onopentag(name) {
      if (nonContent.has(name)) ignoredDepth++;
      if (!ignoredDepth && (name === "img" || name === "video")) found = true;
    },
    ontext(text) {
      if (!ignoredDepth && text.trim()) found = true;
    },
    onclosetag(name) {
      if (nonContent.has(name)) ignoredDepth--;
    },
  });
  parser.end(html);
  return found;
}

// Tiptap may return an empty paragraph object. A photo is valid on its own.
export function hasBody(body: IText["body"]): boolean {
  if (typeof body === "string") return hasArticleContent(body);
  return Boolean(
    body.text?.trim() ||
    body.type === "image" ||
    body.type === "video" ||
    body.content?.some(hasBody),
  );
}

export function hasSection(section: ISection): boolean {
  return (
    !section.removed &&
    Boolean(
      section.title.trim() ||
      hasBody(section.body) ||
      section.items.some((item) => item.trim()),
    )
  );
}
