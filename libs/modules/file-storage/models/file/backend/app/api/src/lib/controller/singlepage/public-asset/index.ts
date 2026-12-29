import type { Context } from "hono";
import { getFileByteRange, getFileContentHeaders } from "@sps/backend-utils";
import {
  PUBLIC_ASSET_REVISION_CONTEXT_KEY,
  RBAC_PUBLIC_CONTEXT_KEY,
} from "@sps/shared-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    const name = c.req.param("name");
    const readRevision: (() => number | undefined) | undefined =
      c.get(RBAC_PUBLIC_CONTEXT_KEY) === true
        ? c.get(PUBLIC_ASSET_REVISION_CONTEXT_KEY)
        : undefined;
    const file =
      name && (await this.service.openPublicAsset(name, readRevision));
    if (!file) {
      c.header("Cache-Control", "private, no-store");
      return c.notFound();
    }
    const headers = getFileContentHeaders(name, file.type);
    headers.set("Cache-Control", "private, no-store");
    if (
      readRevision?.() !== undefined &&
      this.service.isStaticImage(name, file.type)
    ) {
      const etag = `W/"${file.size}-${file.lastModified}"`;
      headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      headers.set("ETag", etag);
      if (c.req.header("If-None-Match") === etag)
        return new Response(null, { status: 304, headers });
    }
    if (file.type) headers.set("Content-Type", file.type);
    if (file.type.startsWith("video/")) {
      headers.set("Accept-Ranges", "bytes");
      const range =
        c.req.method === "HEAD" || c.req.header("If-Range")
          ? undefined
          : getFileByteRange(c.req.header("Range") ?? null, file.size);
      if (range === "unsatisfiable") {
        headers.set("Content-Range", `bytes */${file.size}`);
        headers.set("Content-Length", "0");
        return new Response(null, { status: 416, headers });
      }
      if (range) {
        headers.set(
          "Content-Range",
          `bytes ${range.start}-${range.end}/${file.size}`,
        );
        headers.set("Content-Length", String(range.end - range.start + 1));
        return new Response(file.slice(range.start, range.end + 1), {
          status: 206,
          headers,
        });
      }
    }
    headers.set("Content-Length", String(file.size));
    return new Response(c.req.method === "HEAD" ? null : file, { headers });
  }
}
