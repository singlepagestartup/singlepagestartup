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
        .safeParse(["id", ...keys].map((key) => c.req.param(key)));
      if (!ids.success) {
        throw new HTTPException(400, {
          message: "Invalid wallet resource identifier",
        });
      }
      const [subjectId, ...resources] = ids.data;
      try {
        await check(subjectId, ...resources);
      } catch (error) {
        const failure = getHttpErrorType(error);
        throw new HTTPException(failure.status, {
          message:
            failure.status >= 500
              ? "Wallet access unavailable"
              : failure.message,
        });
      }
      await next();
    });
  }
}
