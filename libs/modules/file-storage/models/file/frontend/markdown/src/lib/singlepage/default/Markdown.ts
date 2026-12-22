import type {
  IContentRecord,
  IContentRenderer,
} from "@sps/shared-frontend-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import {
  getLocalizedAlternativeText,
  getLocalizedText,
} from "@sps/shared-utils/localized-text";
import { internationalization } from "@sps/shared-configuration";
import { isLegacyOrderReceipt } from "@sps/file-storage/models/file/sdk/model";

function publicMediaUrl(file: unknown) {
  if (typeof file !== "string" || /[\s\u0000-\u0020\u007f\\]/u.test(file)) {
    return undefined;
  }
  if (file.startsWith("/")) {
    const parts = file.split("/").slice(1);
    if (
      parts.length < 2 ||
      parts.some(
        (part) => !/^[\w.-]+$/.test(part) || part === "." || part === "..",
      )
    ) {
      return undefined;
    }
    return NEXT_PUBLIC_API_SERVICE_URL.replace(/\/$/, "") + "/public" + file;
  }
  if (!file.startsWith("https://") || !URL.canParse(file)) {
    return undefined;
  }
  const url = new URL(file);
  if (url.username || url.password || url.search || url.hash) {
    return undefined;
  }
  return url.href;
}

function publicMedia(row: Readonly<IContentRecord>) {
  if (
    row.privateDigest ||
    isLegacyOrderReceipt({
      adminTitle:
        typeof row.adminTitle === "string" ? row.adminTitle : undefined,
    })
  ) {
    return undefined;
  }
  const src = publicMediaUrl(row.file);
  const image =
    typeof row.mimeType === "string" &&
    /^image\/[a-z\d.+-]+$/i.test(row.mimeType);
  if (src) {
    return { src, image };
  }
  return undefined;
}

export function visibleMedia(row: Readonly<IContentRecord>) {
  const media = publicMedia(row);
  return Boolean(
    media &&
    (media.image ||
      internationalization.languages.some(
        ({ code }) =>
          getLocalizedText(row.title, code, "") ||
          getLocalizedAlternativeText(row.alt, code)?.trim(),
      )),
  );
}

export const render: IContentRenderer = ({ data, language }) => {
  const media = publicMedia(data);
  if (!media) {
    return [];
  }
  const alt = getLocalizedAlternativeText(data.alt, language) ?? "";
  if (media.image) {
    return [{ type: "image", src: media.src, alt }];
  }
  const title = getLocalizedText(data.title, language, "") || alt.trim();
  return title ? [{ type: "link", text: title, href: media.src }] : [];
};
