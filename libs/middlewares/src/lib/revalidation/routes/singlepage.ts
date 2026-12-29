import { IRouteRule } from "@sps/shared-utils";

/**
 * Framework-default routes that do NOT trigger a revalidation broadcast
 * (singlepage layer). A request matching any rule (path + method) is skipped —
 * authentication and internal action/broadcast writes should not fan out as
 * realtime invalidations. Projects extend in `./startup.ts` or via
 * constructor options.
 */
export const notRevalidatingRoutes: IRouteRule[] = [
  // These writes reach subscription holders through PostgreSQL Consistency.
  // The legacy collection bridge also refreshes old clients without exposing
  // a participant, chat, thread or message ID in a public frame.
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/social-module\/(?:profiles\/[^/]+\/)?chats(?:\/|$)/,
    methods: ["POST", "PUT", "PATCH", "DELETE"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/(?:stores\/[^/]+\/customer-work|ecommerce-module\/stores\/[^/]+\/(?:conversations|employees|crm-module\/(?:tasks|funnels)|orders\/[^/]+\/(?:work|crm-module\/tasks\/[^/]+\/fulfillment)|offers\/[^/]+\/(?:cart|questions)))(?:\/|$)/,
    methods: ["POST", "PATCH", "DELETE"],
  },
  {
    regexPath:
      /^\/api\/social\/(?:messages|threads|chats|actions|profiles-to-(?:messages|actions|chats)|chats-to-(?:messages|actions|threads)|threads-to-(?:messages|actions)|messages-to-file-storage-module-files)\/[^/]+(?:\/|$)/,
    methods: ["POST", "PUT", "PATCH", "DELETE"],
  },
  {
    regexPath: /^\/api\/notification\/notifications\/[^/]+(?:\/|$)/,
    methods: ["POST", "PUT", "PATCH", "DELETE"],
  },
  {
    regexPath: /^\/api\/rbac\/subjects\/host-cache\/revalidate\/?$/,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/host\/pages\/(?:seo-preview(?:\/page)?|indexing\/(?:check|scan|pages|submit))\/?$/,
    methods: ["POST"],
  },
  {
    regexPath: /\/api\/rbac\/subjects\/(authentication)\/(\w+)?/,
    methods: ["POST"],
  },
  {
    regexPath: /\/api\/broadcast\/(\w+)?/,
    methods: ["POST"],
  },
  {
    regexPath: /\/api\/rbac\/actions/,
    methods: ["POST"],
  },
  {
    regexPath: /\/api\/rbac\/actions\/(\w+)?/,
    methods: ["POST"],
  },
];
