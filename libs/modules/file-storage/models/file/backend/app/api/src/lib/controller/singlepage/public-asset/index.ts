import type { Context } from "hono";
import { getFileContentHeaders } from "@sps/backend-utils";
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
    headers.set("Content-Length", String(file.size));
    return new Response(c.req.method === "HEAD" ? null : file, { headers });
  }
}
