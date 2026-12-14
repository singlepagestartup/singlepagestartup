import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../service/startup/protected-widgets";

const id = z.uuid().toLowerCase();
const integerQuery = z.string().regex(/^\d+$/).transform(Number);
const listQuery = z.strictObject({
  search: z.string().trim().max(512).optional(),
  offset: integerQuery.pipe(z.int().min(0).max(2147483647)).optional(),
  limit: integerQuery.pipe(z.int().min(1).max(100)).optional(),
});
const updateBody = z.strictObject({
  data: z.strictObject({
    title: z.record(z.string(), z.string().max(512)),
    description: z.record(z.string(), z.string().max(100_000)),
    expectedUpdatedAt: z.iso.datetime(),
  }),
});

export class Handler {
  constructor(private readonly widgets: Service) {}

  async list(c: Context) {
    try {
      const query = listQuery.parse(c.req.query());
      const data = await this.widgets.list(query);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  async detail(c: Context) {
    try {
      const widgetId = id.parse(c.req.param("widgetId"));
      const data = await this.widgets.detail(widgetId);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  async update(c: Context) {
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      const widgetId = id.parse(c.req.param("widgetId"));
      const body: unknown = await c.req.json().catch(() => undefined);
      const { data: input } = updateBody.parse(body);
      const data = await this.widgets.update(widgetId, input);
      return c.json({ data });
    } catch (error) {
      throw this.failure(error);
    }
  }

  private failure(error: unknown) {
    if (error instanceof z.ZodError) {
      return new HTTPException(422, {
        message: "Validation error. Invalid protected Widget fields",
      });
    }
    const { status, message } = getHttpErrorType(error);
    return new HTTPException(status, {
      message:
        status >= 500
          ? "Internal error. Unable to manage protected Widgets"
          : message,
    });
  }
}
