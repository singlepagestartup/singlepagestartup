import { Hono, type Env } from "hono";
import { cors } from "hono/cors";
import {
  mountApiModules,
  ExceptionFilter,
  ParseQueryMiddleware,
  RequestBodyFitsLimitMiddleware,
} from "@sps/shared-backend-api";
import {
  IsAuthorizedMiddleware,
  SearchIndexingMiddleware,
  RevalidationMiddleware,
  ConsistencyMiddleware,
  HTTPCacheMiddleware,
  ObserverMiddleware,
  RequestIdMiddleware,
  ActionLoggerMiddleware,
  OperatorSecretAttemptsMiddleware,
  ApiRateLimitMiddleware,
} from "@sps/middlewares";
import {
  API_RATE_LIMIT_CONFIGURED,
  MIDDLEWARE_HTTP_CACHE,
} from "@sps/shared-utils";
import { resolveCorsOrigin } from "@sps/backend-utils";
import { app as agentApp } from "@sps/agent/backend/app/api";
import { app as analyticApp } from "@sps/analytic/backend/app/api";
import { app as hostApp } from "@sps/host/backend/app/api";
import {
  app as rbacApp,
  rbacHttpCacheExcludeRoutes,
} from "@sps/rbac/backend/app/api";
import { app as startupApp } from "@sps/startup/backend/app/api";
import { app as crmApp } from "@sps/crm/backend/app/api";
import { app as ecommerceApp } from "@sps/ecommerce/backend/app/api";
import { app as billingApp } from "@sps/billing/backend/app/api";
import { app as notificationApp } from "@sps/notification/backend/app/api";
import { app as blogApp } from "@sps/blog/backend/app/api";
import { app as websiteBuilderApp } from "@sps/website-builder/backend/app/api";
import { app as broadcastApp } from "@sps/broadcast/backend/app/api";
import { app as fileStorageApp } from "@sps/file-storage/backend/app/api";
import { app as socialApp } from "@sps/social/backend/app/api";
import { app as knowledgeApp } from "@sps/knowledge/backend/app/api";
import { contentModules } from "./content-modules";

export const app = new Hono<Env>().basePath("/");
export const apiModules = {
  host: hostApp,
  rbac: rbacApp,
  startup: startupApp,
  crm: crmApp,
  ecommerce: ecommerceApp,
  notification: notificationApp,
  blog: blogApp,
  billing: billingApp,
  "website-builder": websiteBuilderApp,
  "file-storage": fileStorageApp,
  analytic: analyticApp,
  social: socialApp,
  knowledge: knowledgeApp,
  agent: agentApp,
  broadcast: broadcastApp,
};
const revalidationMiddleware = new RevalidationMiddleware();
export const consistencyMiddleware = new ConsistencyMiddleware({
  revalidation: revalidationMiddleware,
  resolveSubjectId: (token) => rbacApp.resolveSubjectId(token),
});
const httpCacheMiddleware = new HTTPCacheMiddleware({
  runtime: consistencyMiddleware.runtime,
  excludedRoutes: [...rbacHttpCacheExcludeRoutes],
});

app.use(
  cors({
    origin: resolveCorsOrigin,
    allowMethods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: [
      "X-CSRF-Token",
      "X-Requested-With",
      "X-SPS-Session",
      "Content-Type",
      "Authorization",
      "Accept",
      "Range",
      "If-Range",
      "X-Set-Cookie",
      "Cache-Control",
      "X-RBAC-SECRET-KEY",
      "X-SPS-Consistency",
      "X-SPS-Query-Tag",
    ],
    credentials: true,
    exposeHeaders: [
      "x-sps-consistency",
      "Retry-After",
      "Accept-Ranges",
      "Content-Range",
      "Content-Disposition",
    ],
    maxAge: 86400,
  }),
);

app.use(new RequestIdMiddleware().init());
if (API_RATE_LIMIT_CONFIGURED) {
  app.use(
    new ApiRateLimitMiddleware({
      resolveSubjectId: (token) => rbacApp.resolveSubjectId(token),
    }).init(),
  );
}

/**
 * Every route refuses a request body larger than `API_MAX_REQUEST_BODY_BYTES`.
 * Bun's `maxRequestBodySize` (see `server.ts`) refuses a declared length above
 * it before any route runs; this middleware also counts a body without a
 * declared length while a route reads it. Module routes may pass a smaller
 * limit of their own, as the file-storage upload routes do.
 */
const requestBodyFitsLimitMiddleware = new RequestBodyFitsLimitMiddleware();
app.use(requestBodyFitsLimitMiddleware.init());

app.use("/api/*", new SearchIndexingMiddleware().init());
const exceptionFilter = new ExceptionFilter();
app.onError((error, c) => exceptionFilter.catch(error, c));

app.use(consistencyMiddleware.init());
app.options("*", (c) => c.body(null, 204));
app.use(new OperatorSecretAttemptsMiddleware().init());
app.use(
  new IsAuthorizedMiddleware({
    dispatchAuthorizationRequest: rbacApp.dispatchAuthorizationRequest,
  }).init(),
);

app.route("/public", fileStorageApp.publicFiles);
consistencyMiddleware.registerRoutes(app);

app.use(new ObserverMiddleware().init());
app.use(revalidationMiddleware.init());
app.use(new ActionLoggerMiddleware().init());
const recordCreation = rbacApp.configureRecordAccess();
app.use(recordCreation);
app.use(new ParseQueryMiddleware().init());

if (MIDDLEWARE_HTTP_CACHE === "true") {
  httpCacheMiddleware.registerRoutes(app);
  app.use(httpCacheMiddleware.init());
}

mountApiModules(app, apiModules, contentModules);
