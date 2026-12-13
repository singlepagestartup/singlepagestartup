import type { IContentModel, IContentRecord } from "@sps/shared-backend-api";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import { isLegacyOrderReceipt } from "@sps/file-storage/models/file/sdk/model";
import { api } from "@sps/file-storage/models/file/sdk/server";

function publicMediaUrl(file: unknown) {
  if (typeof file !== "string" || /[\s\\]/u.test(file)) {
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

function visibleMedia(row: Readonly<IContentRecord>) {
  return (
    !row.privateDigest &&
    typeof row.alt === "string" &&
    !!row.alt.trim() &&
    !isLegacyOrderReceipt({
      adminTitle:
        typeof row.adminTitle === "string" ? row.adminTitle : undefined,
    }) &&
    !!publicMediaUrl(row.file)
  );
}

export const content = {
  api,
  requireExactRead: true,
  variants: {
    default: {
      visible: visibleMedia,
      fields: {
        action: {
          hrefField: "mediaUrl",
          titleField: "alt",
          localize: false,
        },
      },
      project: (_context, row) => ({ mediaUrl: publicMediaUrl(row.file) }),
    },
  },
} satisfies IContentModel;
