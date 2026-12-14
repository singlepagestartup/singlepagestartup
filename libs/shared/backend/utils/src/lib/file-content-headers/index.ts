import { FILE_CONTENT_SECURITY_HEADERS } from "@sps/shared-utils";

/** The static URL and the File content route serve the same untrusted bytes. */
export function getFileContentHeaders(path: string, mimeType?: string | null) {
  const headers = new Headers(FILE_CONTENT_SECURITY_HEADERS);
  const mime = mimeType?.split(";")[0].trim().toLowerCase();
  const name = path.split(/[?#]/)[0];
  const html =
    mime === "text/html" ||
    mime === "application/xhtml+xml" ||
    /\.(?:html?|xhtml)$/i.test(name);
  if (html) {
    headers.set("Content-Disposition", "attachment");
  }
  if (html || mime?.endsWith("xml") || /\.(?:svgz?|xml|xsl)$/i.test(name)) {
    headers.set(
      "Content-Security-Policy",
      "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'",
    );
  }
  return headers;
}

const inlinePrivateMimeTypes = new Set([
  "audio/aac",
  "audio/flac",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/webm",
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

export function isInlinePrivateFileType(mimeType: string) {
  return inlinePrivateMimeTypes.has(mimeType);
}

export function getPrivateFileResponseHeaders() {
  return new Headers({
    ...FILE_CONTENT_SECURITY_HEADERS,
    "content-security-policy": "sandbox; default-src 'none'",
    "Cache-Control": "private, no-store",
    Vary: "Authorization, Cookie",
  });
}

export function getPrivateFileContentHeaders(name: string, mimeType: string) {
  const safeName = Buffer.from(name, "utf8")
    .toString("utf8")
    .replace(/[\x00-\x1f\x7f/\\]/g, "_");
  const encodedName = encodeURIComponent(safeName || "attachment").replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const inline = isInlinePrivateFileType(mimeType);
  const headers = getPrivateFileResponseHeaders();
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Type", inline ? mimeType : "application/octet-stream");
  headers.set(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodedName}`,
  );
  return headers;
}

interface IFileByteRange {
  start: number;
  end: number;
}

export function getFileByteRange(
  range: string | null,
  size: number,
): IFileByteRange | "unsatisfiable" | undefined {
  if (!range || !/^bytes=/i.test(range)) {
    return undefined;
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  if (!match || (!match[1] && !match[2]) || size === 0) {
    return "unsatisfiable";
  }
  const [, first, last] = match;
  if (!first) {
    const suffix = Number(last);
    if (!suffix) {
      return "unsatisfiable";
    }
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(first);
  const end = last ? Math.min(Number(last), size - 1) : size - 1;
  if (start >= size || start > end) {
    return "unsatisfiable";
  }
  return { start, end };
}
