import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../../service";
import { privateArticleWidgetTextSchema } from "../../../../service/singlepage/blog/article/private-widgets";

const id = z.uuid().toLowerCase();
const fields = {
  orderIndex: z.int().min(0).max(2147483647),
  ...privateArticleWidgetTextSchema.shape,
};
const change = z.strictObject({
  data: z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("create"), roleId: id, ...fields }),
    z.strictObject({ action: z.literal("update"), placementId: id, ...fields }),
    z.strictObject({ action: z.enum(["grant", "revoke"]), roleId: id }),
  ]),
});

export class Handler {
  constructor(private readonly widgets: Service["blogArticlePrivateWidgets"]) {}

  async read(c: Context) {
    try {
      const articleId = id.parse(c.req.param("articleId"));
      const subjectId = id.parse(c.get("signedInSubjectId"));
      const data = await this.widgets.read(articleId, subjectId);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  async settings(c: Context) {
    try {
      const articleId = id.parse(c.req.param("articleId"));
      if (c.req.method === "POST") {
        c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
        const body: unknown = await c.req.json().catch(() => undefined);
        const parsed = change.parse(body);
        const data = await this.widgets.change(articleId, parsed.data);
        return c.json({ data });
      }

      const data = await this.widgets.settings(articleId);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  private failure(error: unknown) {
    if (error instanceof z.ZodError) {
      return new HTTPException(422, {
        message: "Validation error. Invalid Article Widget fields",
      });
    }
    const { status, message } = getHttpErrorType(error);
    return new HTTPException(status, {
      message:
        status >= 500
          ? "Internal error. Unable to read or save Article Widgets"
          : message,
    });
  }
}
