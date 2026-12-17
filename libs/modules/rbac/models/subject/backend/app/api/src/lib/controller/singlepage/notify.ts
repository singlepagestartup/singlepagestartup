import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { getHttpErrorType } from "@sps/backend-utils";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Service } from "../../service";

export class Handler {
  constructor(readonly service: Service) {}

  async execute(c: Context, _next: unknown): Promise<Response> {
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC_SECRET_KEY not set");
      }
      const subjectId = c.req.param("uuid");
      if (!subjectId) {
        throw new Error("Validation error. No uuid provided");
      }
      const body = await c.req.parseBody();
      if (typeof body.data !== "string") {
        throw new Error("Validation error. Invalid body");
      }
      const data = JSON.parse(body.data);
      const result = await this.service.notify({ subjectId, data });
      return c.json({ data: result });
    } catch (error) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
