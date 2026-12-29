import { createMiddleware } from "hono/factory";
import { getHttpErrorType } from "@sps/backend-utils";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export class Middleware {
  init(
    check: (
      actorId: string,
      storeId: string,
      ...ids: string[]
    ) => Promise<unknown>,
    ...keys: string[]
  ) {
    return createMiddleware(async (c, next) => {
      const scope = z
        .array(z.uuid())
        .safeParse(["id", "storeId", ...keys].map((name) => c.req.param(name)));
      if (!scope.success)
        throw new HTTPException(422, {
          message: "Validation error. Invalid customer work path",
        });
      const [customerId, storeId, ...resources] = scope.data;
      try {
        await check(customerId, storeId, ...resources);
      } catch (error) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, {
          message: status >= 500 ? "Customer work unavailable" : message,
          cause: details,
        });
      }
      await next();
    });
  }
}
