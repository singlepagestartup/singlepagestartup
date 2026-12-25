import { RequestDeletedRecord } from "@sps/rbac/models/subject/backend/app/middlewares";
import { HTTPException } from "hono/http-exception";
import {
  IRouteRule,
  createMemoryCache,
  PUBLIC_ASSET_REVISION_CONTEXT_KEY,
  PUBLIC_READ_CACHE_MAX_SIZE,
  PUBLIC_READ_CACHE_TTL_MS,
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
 * `allowedRoutes` accepts deny rules that narrow the framework exceptions.
 * Public access to additional routes is granted through RBAC Permission records.
 */
export interface IMiddlewareOptions {
  allowedRoutes?: IRouteRule[];
  dispatchAuthorizationRequest?: Parameters<
    typeof rbacModuleSubjectApi.authenticationIsAuthorized
  >[0]["request"];
}

export class Middleware {
  private readonly publicAssets = createMemoryCache({
    ttlMs: PUBLIC_READ_CACHE_TTL_MS,
    maxSize: PUBLIC_READ_CACHE_MAX_SIZE,
  });
  private allowedRoutesMatcher: RouteMatcher;

  constructor(private readonly options?: IMiddlewareOptions) {
    this.allowedRoutesMatcher = createAllowedRoutesMatcher(
      options?.allowedRoutes,
    );
  }

  init(): MiddlewareHandler<any, any, {}> {
    return new RequestDeletedRecord().init(async (c, next, permissionPath) => {
      const reqMethod = c.req.method.toUpperCase();
      const reqPath = permissionPath ?? c.req.path.toLowerCase();
      const secretKey = readRbacSecret(c);

      if (rbacSecretMatches(secretKey)) {
        c.header("Cache-Control", "private, no-store");
        c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);
      }

      if (
        !permissionPath &&
        this.allowedRoutesMatcher.matches(reqPath, reqMethod)
      ) {
        return next();
      }

      try {
        const token = authorization(c);
        const readRevision: (() => number | undefined) | undefined = c.get(
          PUBLIC_ASSET_REVISION_CONTEXT_KEY,
        );
        const revision = readRevision?.();
        const key =
          !permissionPath && revision !== undefined && reqPath.length <= 2048
            ? `${reqMethod} ${reqPath}`
            : undefined;
        if (key && this.publicAssets.peek<number>(key) === revision) {
          c.set(RBAC_PUBLIC_CONTEXT_KEY, true);
          return next();
        }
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
        if (decision?.ok !== true || typeof decision.public !== "boolean") {
          throw new Error("Permission error. Missing authorization decision");
        }
        c.set(RBAC_PUBLIC_CONTEXT_KEY, decision.public);
        if (key && decision.public && revision === readRevision?.()) {
          this.publicAssets.set(key, revision);
        }
      } catch (error: any) {
        c.header("Cache-Control", "private, no-store");
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }

      return next();
    });
  }
}
