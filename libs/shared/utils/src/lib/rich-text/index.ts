import {
  publicationImageDirectory,
  publicationVideoDirectory,
  publicationDownloadDirectory,
  UUID_VALUE_REGEX,
} from "../constants";
import {
  publicationPhotoExtensions,
  publicationPhotoMimeTypes,
} from "../constants/publication-material";

export function isExternalArticleLink(href: string, site: string) {
  const base = URL.canParse(site) ? site : "https://relative.invalid";
  if (!URL.canParse(href, base)) return false;
  const url = new URL(href, base);
  return (
    ["http:", "https:"].includes(url.protocol) &&
    url.origin !== new URL(base).origin
  );
}

interface IEditorNode {
  type?: string;
  text?: string;
  content?: IEditorNode[];
}

function readNode(node: IEditorNode): string {
  if (!node || typeof node !== "object") return "";
  if (typeof node.text === "string") return node.text;
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";

  const separatesBlocks =
    node.type === "doc" ||
    node.type === "bulletList" ||
    node.type === "orderedList" ||
    node.type === "listItem" ||
    node.type === "blockquote";
  return node.content.map(readNode).join(separatesBlocks ? "\n" : "");
}

/** Extract the text of a stored editor document. Leave ordinary text intact. */
export function richTextToPlainText(value?: string | null): string {
  if (!value) return "";
  if (!value.trimStart().startsWith("{")) return value;

  try {
    const document: IEditorNode = JSON.parse(value);
    if (document?.type === "doc") return readNode(document).trim();
  } catch {
    // A plain-text value can start with a brace.
  }

  return value;
}

export function isPublicationPhotoFile(file: { name: string; type: string }) {
  if (file.type && file.type !== "application/octet-stream") {
    return publicationPhotoMimeTypes.includes(file.type);
  }
  const name = file.name.toLowerCase();
  return publicationPhotoExtensions.some((ext) => name.endsWith(ext));
}

export function publicPublicationImagePath(fileId: string) {
  return `/public/${publicationImageDirectory}/${fileId}.webp`;
}

export function publicPublicationImageId(src: string) {
  const prefix = `/public/${publicationImageDirectory}/`;
  if (!src.startsWith(prefix) || !src.endsWith(".webp")) {
    return undefined;
  }
  const id = src.slice(prefix.length, -5);
  return UUID_VALUE_REGEX.test(id) && id === id.toLowerCase() ? id : undefined;
}
export function publicPublicationVideoPath(
  fileId: string,
  extension: "mp4" | "webm",
) {
  return `/public/${publicationVideoDirectory}/${fileId}.${extension}`;
}

export function publicPublicationVideoId(src: string) {
  const prefix = `/public/${publicationVideoDirectory}/`;
  if (
    !src.startsWith(prefix) ||
    !(src.endsWith(".mp4") || src.endsWith(".webm"))
  )
    return undefined;
  const id = src.slice(prefix.length, src.lastIndexOf("."));
  return UUID_VALUE_REGEX.test(id) && id === id.toLowerCase() ? id : undefined;
}

export function publicationDraftImageId(src: string) {
  if (!src.startsWith("draft:")) {
    return undefined;
  }
  const id = src.slice(6);
  return UUID_VALUE_REGEX.test(id) && id === id.toLowerCase() ? id : undefined;
}

export function publicPublicationDownloadPath(fileId: string) {
  return "/public/" + publicationDownloadDirectory + "/" + fileId + ".bin";
}

export function publicPublicationDownloadId(src: string) {
  const id = src.slice(-40, -4);
  return UUID_VALUE_REGEX.test(id) &&
    id === id.toLowerCase() &&
    src === publicPublicationDownloadPath(id)
    ? id
    : undefined;
}
