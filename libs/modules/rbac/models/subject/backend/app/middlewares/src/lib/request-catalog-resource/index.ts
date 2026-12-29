import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export class Middleware {
  init(
    check: (subjectId: string, ...ids: string[]) => Promise<unknown>,
    ...keys: string[]
  ) {
    return createMiddleware(async (c, next) => {
      const ids = z
        .array(z.uuid().toLowerCase())
        .safeParse([
          c.get("signedInSubjectId"),
          ...keys.map((key) => c.req.param(key)),
        ]);
      if (!ids.success)
        throw new HTTPException(400, {
          message: "Validation error. Invalid catalog resource identifier",
        });
      const [subjectId, ...resources] = ids.data;
      try {
        await check(subjectId, ...resources);
      } catch (error) {
        const { status, message } = getHttpErrorType(error);
        throw new HTTPException(status, {
          message: status >= 500 ? "Catalogue access is unavailable" : message,
        });
      }
      await next();
    });
  }
}
