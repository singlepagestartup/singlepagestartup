import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { getHttpErrorType } from "@sps/backend-utils";
import { z } from "zod";

export class Middleware {
  init(
    check: (
      customerId: string,
      storeId: string | undefined,
      ...ids: string[]
    ) => Promise<unknown>,
    ...keys: string[]
  ) {
    return createMiddleware(async (c, next) => {
      const ids = z
        .array(z.uuid())
        .safeParse(keys.map((key) => c.req.param(key)));
      const customerId = c.req.param("id");
      if (!ids.success || !customerId)
        throw new HTTPException(400, {
          message: "Validation error. Choose a conversation",
        });
      try {
        await check(customerId, c.get("storefrontStoreId"), ...ids.data);
      } catch (error) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }
      await next();
    });
  }
}
