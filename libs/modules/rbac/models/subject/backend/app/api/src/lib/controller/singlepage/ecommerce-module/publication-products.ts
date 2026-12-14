import { getHttpErrorType } from "@sps/backend-utils";
import { publicationProductCreateSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publication-products";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Service } from "../../../service/singlepage/ecommerce/publication-products";

const createEnvelope = z.strictObject({ data: publicationProductCreateSchema });

export class Handler {
  constructor(private readonly service: Service) {}

  async list(c: Context): Promise<Response> {
    try {
      const scope = this.scope(c);
      const data = await withConsistencySnapshot(() =>
        this.service.list(scope),
      );
      return c.json({ data });
    } catch (error) {
      throw this.httpError(error);
    }
  }

  async create(c: Context): Promise<Response> {
    c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
    try {
      const scope = this.scope(c);
      const body: unknown = await c.req.json().catch(() => undefined);
      const { data: input } = createEnvelope.parse(body);
      const data = await this.service.create(scope, input);
      return c.json({ data }, 201);
    } catch (error) {
      throw this.httpError(error);
    }
  }

  private scope(c: Context) {
    c.header("Cache-Control", "private, no-store");
    const subjectId = c.get("signedInSubjectId");
    if (!subjectId) {
      throw new HTTPException(401, {
        message: "Authentication error. Sign in to manage publication products",
      });
    }
    const profileId = z.uuid().parse(c.req.param("profileId")).toLowerCase();
    return { subjectId, profileId };
  }

  private httpError(error: unknown) {
    if (error instanceof HTTPException) {
      return error;
    }
    if (error instanceof z.ZodError) {
      return new HTTPException(422, {
        message: "Validation error. Invalid publication product parameters",
      });
    }
    const { status, message, details } = getHttpErrorType(error);
    return new HTTPException(status, { message, cause: details });
  }
}
