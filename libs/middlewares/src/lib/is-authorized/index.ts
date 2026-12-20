import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import {
  IRouteRule,
  RBAC_PRIVILEGED_CONTEXT_KEY,
  RBAC_REVOKED_SUBJECT_CONTEXT_KEY,
  RouteMatcher,
  createMemoryCache,
} from "@sps/shared-utils";
import {
  consistencyContext,
  isAdministrativeRoute,
  isRecordRoute,
  isRecordCollection,
} from "@sps/shared-backend-api";
import { Context, MiddlewareHandler } from "hono";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import { decode } from "hono/jwt";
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

const inFlight = new Map<string, Promise<void>>();
const cache = createMemoryCache({ ttlMs: 30_000, maxSize: 5000 });

export class Middleware {
  private allowedRoutesMatcher: RouteMatcher;

  constructor(private readonly options?: IMiddlewareOptions) {
    this.allowedRoutesMatcher = createAllowedRoutesMatcher(
      options?.allowedRoutes,
    );
  }

  init(): MiddlewareHandler<any, any, {}> {
    return createMiddleware(async (c, next) => {
      const proceed = async () => {
        await next();

        this.markRevokedSubject(c);
      };

      const reqMethod = c.req.method.toUpperCase();
      const reqPath = c.req.path.toLowerCase();
      const detail = isRecordRoute(reqPath);
      const administrative = isAdministrativeRoute(reqPath, reqMethod);
      const cacheable =
        !administrative && !detail && !isRecordCollection(reqPath);
      if (!cacheable) {
        c.header("Cache-Control", "private, no-store");
      }
      const secretKey = readRbacSecret(c);
      const token = authorization(c);

      if (rbacSecretMatches(secretKey)) {
        // A server-verified credential is scoped to this request only.
        c.header("Cache-Control", "private, no-store");
        c.set(RBAC_PRIVILEGED_CONTEXT_KEY, true);

        return next();
      }

      if (
        !administrative &&
        this.allowedRoutesMatcher.matches(reqPath, reqMethod)
      ) {
        return proceed();
      }

      try {
        const headers: Record<string, string> = {
          ...(secretKey ? { "X-RBAC-SECRET-KEY": secretKey } : {}),
          ...(token ? { Authorization: token } : {}),
          "Cache-Control": "no-store",
          "X-SPS-Consistency": "1",
        };

        const cacheKey = `${reqMethod}:${reqPath}:${token || ""}:${secretKey || ""}`;
        if (
          cacheable &&
          (await cache.getAsync<boolean>(cacheKey)) &&
          !this.isAuthorizationInvalidated(token)
        ) {
          return proceed();
        }

        const existing = cacheable ? inFlight.get(cacheKey) : undefined;
        if (existing) {
          await existing;
          if (cacheable) cache.set(cacheKey, true);
        } else {
          const promise = (async () => {
            try {
              const decision =
                await rbacModuleSubjectApi.authenticationIsAuthorized({
                  request: cacheable
                    ? undefined
                    : this.options?.dispatchAuthorizationRequest,
                  params: {
                    permission: {
                      route: reqPath,
                      method: reqMethod,
                      type: "HTTP",
                    },
                  },
                  options: { headers },
                });
              if (decision?.ok !== true) {
                throw new Error(
                  "Permission error. Missing authorization decision",
                );
              }
              // Only the mounted Subject decision may opt a record into the API cache.
              if (
                !cacheable &&
                reqMethod === "GET" &&
                decision.public === true
              ) {
                const context = consistencyContext.getStore();
                if (detail) {
                  if (context) context.publicRecord = true;
                  c.header("Cache-Control", "no-cache");
                } else if (context) {
                  context.publicCollection = "authorized";
                }
              }
            } finally {
              if (cacheable) inFlight.delete(cacheKey);
            }
          })();

          if (cacheable) inFlight.set(cacheKey, promise);
          await promise;
          if (cacheable) cache.set(cacheKey, true);
        }
      } catch (error: any) {
        const { status, message, details } = getHttpErrorType(error);
        throw new HTTPException(status, { message, cause: details });
      }

      return proceed();
    });
  }

  /**
   * A handler that revokes the tokens of a subject, as logout does, names the
   * subject in the request context. For as long as cached decisions can live,
   * no token of that subject is answered from them, so the next request with
   * any of its tokens reaches the subject service, which refuses it.
   */
  private markRevokedSubject(c: Context) {
    const subjectId = c.get(RBAC_REVOKED_SUBJECT_CONTEXT_KEY);

    if (typeof subjectId === "string" && subjectId) {
      cache.set(`revoked-subject:${subjectId}`, true);
    }
  }

  /**
   * A cached decision cannot outlive the token or a subject's logout. Reading
   * the payload here only rejects cache reuse: the complete authorization
   * service verifies any token that does not have a reusable decision.
   */
  private isAuthorizationInvalidated(authorization?: string) {
    if (!authorization) {
      return false;
    }

    try {
      const payload = decode(authorization).payload;

      if (
        typeof payload.exp === "number" &&
        payload.exp <= Math.floor(Date.now() / 1000)
      ) {
        return true;
      }

      const subject = payload["subject"] as { id?: unknown } | undefined;

      return (
        typeof subject?.id === "string" &&
        Boolean(cache.get<boolean>(`revoked-subject:${subject.id}`))
      );
    } catch {
      return true;
    }
  }
}
