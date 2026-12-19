import { IRouteRule } from "@sps/shared-utils";
import { controllerGuardedRoutes } from "@sps/rbac/models/permission/backend/app/api/src/lib/service/singlepage/sensitive-routes";

export { controllerGuardedRoutes };

/**
 * Framework routes that skip the global role check (singlepage layer).
 *
 * Public endpoints accept anonymous requests; controller-guarded routes still
 * enforce their own authentication and ownership checks. Projects add rules
 * in `./startup.ts` or via constructor options.
 *
 * Every rule is anchored at both ends and names the routes it opens: the
 * matcher tests the lowercased path, so a rule without `^` and `$` also opens
 * any sub-route, any sibling whose name starts the same way and any path that
 * embeds the same segments (issue #308). A route that leaves this list is
 * decided by the permission service like every other route.
 */
export const allowedRoutes: IRouteRule[] = [
  ...controllerGuardedRoutes,
  {
    regexPath: /^\/favicon\.ico$/,
    methods: ["GET"],
  },
  /**
   * Session, sign-in and registration routes check their own credentials.
   * Password recovery uses the project's POST permissions for both steps.
   */
  {
    regexPath:
      /^\/api\/rbac\/subjects\/authentication\/(is-authorized|me|init)$/,
    methods: ["GET"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/authentication\/(refresh|logout|ethereum-virtual-machine(?:\/nonce)?)$/,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/authentication\/email-and-password\/(registration|authentication)$/,
    methods: ["POST"],
  },
  /**
   * OAuth start (`oauth/:provider`) and code exchange (`oauth/exchange`) share
   * one shape; the provider's callback is the redirect target. The service
   * refuses a provider it does not support.
   */
  {
    regexPath: /^\/api\/rbac\/subjects\/authentication\/oauth\/[a-z0-9-]+$/,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/authentication\/oauth\/[a-z0-9-]+\/callback$/,
    methods: ["GET"],
  },
  /** Operations which resolve the public Host page. */
  {
    regexPath: /^\/api\/host\/pages\/(find-by-url|urls|url-segment-value)$/,
    methods: ["GET"],
  },
  { regexPath: /^\/api\/host\/pages\/seo\/?$/, methods: ["GET"] },
  { regexPath: /^\/api\/host\/pages\/content\/?$/, methods: ["GET"] },
  { regexPath: /^\/api\/host\/pages\/seo-preview\/?$/, methods: ["POST"] },
  // The Page draft operation verifies the authenticated administrator itself.
  {
    regexPath: /^\/api\/host\/pages\/seo-preview\/page\/?$/,
    methods: ["POST"],
  },
];
