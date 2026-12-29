import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export class Middleware {
  init(
    check: (actorId: string, ...ids: string[]) => Promise<unknown>,
    ...keys: string[]
  ) {
    return createMiddleware(async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      c.header("X-SPS-SKIP-ACTION-LOGGER", "1");
      const scope = z
        .array(z.uuid())
        .safeParse([
          c.get("signedInSubjectId"),
          ...keys.map((key) => c.req.param(key)),
        ]);
      if (!scope.success)
        throw new HTTPException(422, {
          message: "Validation error. Invalid provider identifier",
        });
      const [actor, ...resources] = scope.data;
      try {
        await check(actor, ...resources);
      } catch (error) {
        const { status } = getHttpErrorType(error);
        throw new HTTPException(status, {
          message:
            status >= 500
              ? "Provider connection unavailable"
              : "Provider access denied",
        });
      }
      await next();
    });
  }
}
