import { rbacSecretMatches, readRbacSecret } from "@sps/backend-utils";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";

export class Middleware {
  init() {
    return createMiddleware(async (c, next) => {
      if (!rbacSecretMatches(readRbacSecret(c))) {
        throw new HTTPException(401, {
          message: "Operator credentials required",
        });
      }
      return next();
    });
  }
}
