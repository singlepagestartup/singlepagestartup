import { getHttpErrorType } from "@sps/backend-utils";
import type { Service } from "../../../../../../service";
import { Service as ProfileOwnership } from "../../../../../../service/startup/social-module/profile/ownership";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

export class Handler {
  constructor(private readonly service: Service) {}
  async execute(c: Context): Promise<Response> {
    try {
      const id = c.req.param("socialModuleProfileId");
      const subjectId = c.req.param("id");
      if (!id || !subjectId)
        throw new Error(
          "Validation error. Profile and Subject ids are required",
        );
      const body = await c.req.json<{ data?: Record<string, unknown> }>();
      const data = body?.data;
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        Object.keys(data).some(
          (key) => !["title", "subtitle", "description", "slug"].includes(key),
        )
      )
        throw new Error("Validation error. Invalid Profile payload");
      const allowed: Record<string, unknown> = {};
      for (const key of ["title", "subtitle", "description"]) {
        if (data[key] !== undefined) {
          if (
            !data[key] ||
            typeof data[key] !== "object" ||
            Array.isArray(data[key]) ||
            Object.values(data[key]).some((value) => typeof value !== "string")
          )
            throw new Error("Validation error. Invalid Profile text");
          allowed[key] = data[key];
        }
      }
      if (data.slug !== undefined) {
        if (
          typeof data.slug !== "string" ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug) ||
          data.slug.length > 100
        )
          throw new Error("Validation error. Invalid Profile slug");
        allowed.slug = data.slug;
      }
      const profile = await new ProfileOwnership(this.service).update(
        subjectId,
        id,
        allowed,
      );

      return c.json({
        data: profile,
      });
    } catch (error: unknown) {
      const { status, message, details } = getHttpErrorType(error);
      throw new HTTPException(status, { message, cause: details });
    }
  }
}
