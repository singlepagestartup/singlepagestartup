import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export class Middleware {
  init(
    check: (scope: {
      subjectId: string;
      profileId: string;
      articleId: string;
      placementId: string;
    }) => Promise<unknown>,
  ) {
    const id = z.uuid().toLowerCase();
    const scope = z.object({
      subjectId: id,
      profileId: id,
      articleId: id,
      placementId: id,
    });
    return createMiddleware(async (c, next) => {
      const parsed = scope.safeParse({
        subjectId: c.get("signedInSubjectId"),
        profileId: c.req.param("profileId"),
        articleId: c.req.param("articleId"),
        placementId: c.req.param("placementId"),
      });
      if (!parsed.success) {
        throw new HTTPException(422, {
          message: "Invalid publication identifier",
        });
      }
      try {
        await check(parsed.data);
      } catch (error) {
        const { status, message } = getHttpErrorType(error);
        throw new HTTPException(status, {
          message: status >= 500 ? "Publication access unavailable" : message,
        });
      }
      await next();
    });
  }
}
