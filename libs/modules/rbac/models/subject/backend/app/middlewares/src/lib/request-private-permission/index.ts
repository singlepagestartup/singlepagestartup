import { RBAC_PUBLIC_CONTEXT_KEY } from "@sps/shared-utils";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";

/** A role-less permission is public. Private operations require the gateway's private decision. */
export class Middleware {
  init() {
    return createMiddleware(async (c, next) => {
      c.header("Cache-Control", "private, no-store");
      if (c.get(RBAC_PUBLIC_CONTEXT_KEY) !== false) {
        throw new HTTPException(403, {
          message: "Permission error. A private route grant is required",
        });
      }
      await next();
    });
  }
}
