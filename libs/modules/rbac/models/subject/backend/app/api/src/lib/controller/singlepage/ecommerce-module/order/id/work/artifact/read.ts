import type { Context } from "hono";
import { orderArtifactIds, orderWorkError } from "../input";
import type { Service } from "../../../../../../../service/singlepage/ecommerce/order/work/artifact/read";
import { getFileContentHeaders } from "@sps/backend-utils";
import { z } from "zod";

export class Handler {
  constructor(private readonly operation: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const { actorId, orderId, artifactId } = orderArtifactIds(c);
      const method = c.req.method;
      if (method !== "GET" && method !== "HEAD")
        throw new Error("Validation error. Invalid order file request");
      const file = await this.operation.execute(
        actorId,
        orderId,
        artifactId,
        method,
        z.uuid().optional().parse(c.req.query("storeId")),
      );
      const headers = getFileContentHeaders(file.name, file.mimeType);
      headers.set("Cache-Control", "private, no-store");
      headers.set("Vary", "Authorization, Cookie");
      headers.set("Content-Type", file.mimeType);
      headers.set("Content-Length", String(file.size));
      const disposition =
        headers.get("Content-Disposition") ??
        (file.mimeType === "application/octet-stream"
          ? "attachment"
          : "inline");
      headers.set(
        "Content-Disposition",
        `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      );
      const body = method === "HEAD" ? null : Uint8Array.from(file.bytes);
      return new Response(body, { headers });
    } catch (error) {
      throw orderWorkError(error);
    }
  }
}
