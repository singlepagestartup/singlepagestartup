import { IRouteRule } from "@sps/shared-utils";

/**
 * Framework-default routes the observer pipeline SKIPS (singlepage layer).
 *
 * A request matching any rule does not trigger observer broadcast pipelines —
 * broadcast endpoints are excluded to avoid recursive observation. Projects
 * extend in `./startup.ts` or via constructor options.
 */
export const skippedRoutes: IRouteRule[] = [
  // Mutation responses may contain unpublished text, file names and grants.
  {
    regexPath:
      /^\/api\/rbac\/subjects\/blog-module\/articles\/[^/]+\/private-files\/?$/i,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/blog-module\/articles\/[^/]+\/private-files\/[^/]+\/roles\/[^/]+\/?$/i,
    methods: ["POST", "DELETE"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/blog-module\/article-access-products\/?$/i,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/blog-module\/articles(?:\/[^/]+\/(?:widgets|files))?\/?$/i,
    methods: ["POST"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/blog-module\/articles\/[^/]+\/?$/i,
    methods: ["PATCH", "DELETE"],
  },
  {
    regexPath: /\/api\/broadcast/,
  },
];
