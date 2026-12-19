import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { RBAC_JWT_SECRET, RBAC_SECRET_KEY } from "@sps/shared-utils";
import { MiddlewareHandler } from "hono";
import {
  authorization,
  getHttpErrorType,
  readRbacSecret,
  rbacSecretMatches,
  verifyJwt,
} from "@sps/backend-utils";

export interface IMiddlewareGeneric {}

export class Middleware {
  init(options?: {
    requireJwt?: boolean;
    activeSubjectId?: (token: string) => Promise<string | undefined | null>;
  }): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      try {
        if (!RBAC_JWT_SECRET) {
          throw new Error("Configuration error. RBAC_JWT_SECRET not set");
        }

        if (!RBAC_SECRET_KEY) {
          throw new Error("Configuration error. RBAC_SECRET_KEY not set");
        }

        const secretKey = readRbacSecret(c);

        const id = c.req.param("id") || c.req.param("uuid");

        if (!id) {
          throw new Error("Validation error. No id provided");
        }

        if (!secretKey || options?.requireJwt) {
          const token = authorization(c);

          if (!token) {
            throw new Error("Validation error. No JWT token provided");
          }

          const decoded = await verifyJwt(token, RBAC_JWT_SECRET, {
            type: "access",
          });

          if (decoded?.["subject"]?.["id"] !== id) {
            throw new Error(
              "Authorization error. Only profile owner can get access",
            );
          }
          if (
            options?.activeSubjectId &&
            (await options.activeSubjectId(token)) !== id
          ) {
            throw new Error(
              "Authentication error. The session is no longer valid",
            );
          }
        } else {
          if (!rbacSecretMatches(secretKey)) {
            throw new Error("Validation error. Wrong secret key");
          }
        }

        if (options?.requireJwt) {
          c.header("Cache-Control", "private, no-store");
        }
        return next();
      } catch (error: any) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }
    });
  }
}
