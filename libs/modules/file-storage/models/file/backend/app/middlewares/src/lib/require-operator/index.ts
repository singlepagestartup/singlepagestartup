import {
  getPrivateFileResponseHeaders,
  rbacSecretMatches,
  readRbacSecret,
} from "@sps/backend-utils";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";

export class Middleware {
  init() {
    return createMiddleware(async (c, next) => {
      getPrivateFileResponseHeaders().forEach((value, name) =>
        c.header(name, value),
      );
      if (!rbacSecretMatches(readRbacSecret(c))) {
        throw new HTTPException(401, {
          message: "Authentication error. Unauthorized",
        });
      }
      return next();
    });
  }
}
