import type { Context } from "hono";
import { getFileContentHeaders } from "@sps/backend-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context) {
    c.header("Cache-Control", "private, no-store");
    const name = c.req.param("name");
    const file = name && (await this.service.openPublicAsset(name));
    if (!file) {
      return c.notFound();
    }
    const headers = getFileContentHeaders(name, file.type);
    headers.set("Cache-Control", "private, no-store");
    if (file.type) headers.set("Content-Type", file.type);
    headers.set("Content-Length", String(file.size));
    return new Response(c.req.method === "HEAD" ? null : file, { headers });
  }
}
