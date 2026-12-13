import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { pageContentReadQuerySchema } from "@sps/host/models/page/sdk/model";
import { internationalization } from "@sps/shared-configuration";
import { isHostDocumentPath, resolveSeoRoute } from "@sps/shared-utils";
import type { Service } from "../../../service";

export class Handler {
  constructor(private readonly service: Service) {}

  async execute(c: Context): Promise<Response> {
    c.header("Cache-Control", "no-store");
    c.header("X-Robots-Tag", "noindex");

    const parsed = pageContentReadQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      throw new HTTPException(400, {
        message: "Validation error. Expected a site pathname or search query.",
      });
    }

    if (parsed.data.url !== undefined) {
      const { pathname } = resolveSeoRoute(
        parsed.data.url,
        internationalization.languages.map(({ code }) => code),
        internationalization.defaultLanguage.code,
      );
      if (!isHostDocumentPath(pathname.split("/").filter(Boolean))) {
        throw new HTTPException(404, { message: "Page content not found" });
      }
    }

    try {
      const data =
        parsed.data.q !== undefined
          ? await this.service.search.query(parsed.data.q, c.req.raw.signal)
          : await this.service.content.resolve(parsed.data.url);
      return c.json({ data });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
