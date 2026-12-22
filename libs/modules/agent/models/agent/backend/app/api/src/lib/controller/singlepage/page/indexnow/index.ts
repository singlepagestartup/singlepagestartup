import type { Context } from "hono";
import { getHttpErrorType } from "@sps/backend-utils";
import { HTTPException } from "hono/http-exception";
import type { Service } from "../../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    try {
      const scan = await this.service.modules.host.page.indexing.scan({
        scheduled: true,
      });
      if (scan.status === "running") {
        return c.json({ data: { ok: false } }, 409);
      }
      if (scan.status === "failed" || scan.status === "waiting" || scan.error) {
        return c.json({ data: { ok: false } }, 502);
      }
      return c.json({ data: { ok: true } });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
