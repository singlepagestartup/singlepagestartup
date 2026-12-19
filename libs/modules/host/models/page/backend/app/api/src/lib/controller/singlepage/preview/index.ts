import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  PRIVATE_RESPONSE_CONTEXT_KEY,
  READ_ONLY_OPERATION_CONTEXT_KEY,
} from "@sps/shared-utils";
import {
  pageSeoPreviewSchema,
  seoPreviewSchema,
} from "@sps/host/models/page/sdk/model";
import type { Service } from "../../../service";

export class Handler {
  constructor(
    private readonly service: Service,
    private readonly pageDraft = false,
  ) {}

  async execute(c: Context): Promise<Response> {
    c.set(READ_ONLY_OPERATION_CONTEXT_KEY, true);
    if (this.pageDraft) {
      c.set(PRIVATE_RESPONSE_CONTEXT_KEY, true);
    }
    c.header(
      "Cache-Control",
      this.pageDraft ? "private, no-store" : "no-store",
    );
    c.header("X-Robots-Tag", "noindex");
    try {
      const body = await c.req.text();
      if (new TextEncoder().encode(body).length > 65536)
        throw new HTTPException(413, {
          message: "Validation error. Preview is too large",
        });
      const schema = this.pageDraft ? pageSeoPreviewSchema : seoPreviewSchema;
      const parsed = schema.safeParse(JSON.parse(body));
      if (!parsed.success)
        throw new HTTPException(400, {
          message: `Validation error. ${parsed.error.issues[0].message}`,
        });
      const data = await this.service.seo.preview(parsed.data);

      return c.json({ data });
    } catch (error) {
      if (error instanceof HTTPException) throw error;
      if (error instanceof SyntaxError)
        throw new HTTPException(400, {
          message: "Validation error. Invalid JSON",
        });
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status >= 500 ? 503 : status, {
        message:
          status >= 500
            ? "Internal error. Preview is temporarily unavailable"
            : message,
        cause: details,
      });
    }
  }
}
