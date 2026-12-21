import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  IRouteRule,
  RBAC_PRIVILEGED_CONTEXT_KEY,
  RBAC_PUBLIC_CONTEXT_KEY,
  RouteMatcher,
} from "@sps/shared-utils";
import { MiddlewareHandler } from "hono";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  authorization,
  getHttpErrorType,
  readRbacSecret,
  rbacSecretMatches,
} from "@sps/backend-utils";
import { createAllowedRoutesMatcher } from "./routes";

export type IMiddlewareGeneric = unknown;

/**
 * Project extension seam: framework consumers register routes allowed without
 * authentication via constructor options, merged with the framework defaults
 * (`routes/singlepage.ts`) and the project layer (`routes/startup.ts`).
 */
export interface IMiddlewareOptions {
  allowedRoutes?: IRouteRule[];
  dispatchAuthorizationRequest?: Parameters<
    typeof rbacModuleSubjectApi.authenticationIsAuthorized
  >[0]["request"];
}

export class Middleware {
  private allowedRoutesMatcher: RouteMatcher;

  constructor(private readonly options?: IMiddlewareOptions) {
    this.allowedRoutesMatcher = createAllowedRoutesMatcher(
      options?.allowedRoutes,
    );
  }

  init(): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      const reqMethod = c.req.method.toUpperCase();
      const reqPath = c.req.path.toLowerCase();
      const secretKey = readRbacSecret(c);

      if (rbacSecretMatches(secretKey)) {
        c.header("Cache-Control", "private, no-store");
        c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
      }

      if (this.allowedRoutesMatcher.matches(reqPath, reqMethod)) {
        return next();
      }

      try {
        const token = authorization(c);
        const decision = await rbacModuleSubjectApi.authenticationIsAuthorized({
          request: this.options?.dispatchAuthorizationRequest,
          params: {
            permission: {
              route: reqPath,
              method: reqMethod,
              type: "HTTP",
            },
          },
          options: {
            headers: {
              ...(secretKey ? { "X-RBAC-SECRET-KEY": secretKey } : {}),
              ...(token ? { Authorization: token } : {}),
              "Cache-Control": "no-store",
              "X-SPS-Consistency": "1",
            },
          },
        });
        if (decision?.ok !== true) {
          throw new Error("Permission error. Missing authorization decision");
        }
        c.set(RBAC_PUBLIC_CONTEXT_KEY, decision.public === true);
      } catch (error: any) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }

      return next();
    });
  }
}
