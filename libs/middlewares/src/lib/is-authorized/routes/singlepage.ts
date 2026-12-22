import { IRouteRule, RBAC_DIAGNOSTICS_READ_PATH } from "@sps/shared-utils";

/**
 * Framework routes that skip the permission check (Singlepage layer).
 *
 * Authentication endpoints and administrative diagnostic reads check their own
 * credentials. The favicon and Page SEO GET routes also run before RBAC.
 * All other routes require the permission service's decision before
 * controller-level checks.
 *
 * Anchor rules at both ends to confine each exception to its named paths
 * and methods. Projects may narrow the list through Startup or constructor
 * deny rules.
 */
export const allowedRoutes: IRouteRule[] = [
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
  // Every diagnostics read verifies an active access JWT and the admin role
  // in RequestAuthenticatedAdmin, including requests carrying operator credentials.
  { regexPath: RBAC_DIAGNOSTICS_READ_PATH, methods: ["GET", "HEAD"] },
  { regexPath: /^\/api\/host\/pages\/seo\/?$/, methods: ["GET"] },
];
