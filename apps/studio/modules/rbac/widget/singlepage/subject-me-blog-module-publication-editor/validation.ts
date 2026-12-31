import type { IText, ISection } from "./interface";

// Tiptap may return an empty paragraph object. A photo is valid on its own.
export function hasBody(body: IText["body"]): boolean {
  if (typeof body === "string")
    return (
      /<(img|video)\b/i.test(body) ||
      Boolean(
        body
          .replace(/<[^>]+>/g, "")
          .replace(/&nbsp;/g, " ")
          .trim(),
      )
    );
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
