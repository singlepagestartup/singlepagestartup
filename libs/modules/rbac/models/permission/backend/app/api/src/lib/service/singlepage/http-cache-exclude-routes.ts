import type { IRouteRule } from "@sps/shared-utils";
import {
  controllerGuardedRoutes,
  privateArticleFileSettingsRoute,
  privateArticleWidgetSettingsRoute,
  protectedWidgetAdminRoute,
  publicationRoutes,
  crmAdminListRoute,
  privateCommerceRoutes,
  privateFileOwnershipRoute,
  relationAdminListRoute,
} from "./sensitive-routes";

export const rbacHttpCacheExcludeRoutes: IRouteRule[] = [
  ...controllerGuardedRoutes,
  {
    regexPath: /^\/api\/[^/]+\/[^/]+\/populate\/?$/i,
    methods: ["GET", "HEAD"],
  },
  {
    // The session reader validates token expiry inside its handler.
    regexPath: /^\/api\/rbac\/subjects\/authentication\/me\/?$/i,
    methods: ["GET", "HEAD"],
  },
  ...publicationRoutes,
  privateArticleFileSettingsRoute,
  privateArticleWidgetSettingsRoute,
  protectedWidgetAdminRoute,
  {
    regexPath:
      /^\/api\/rbac\/subjects\/me\/blog-module\/articles\/[0-9a-f-]+\/private-files\/?$/i,
    methods: ["GET", "HEAD"],
  },
  {
    // Older entries may predate the visibility scopes on these routes.
    regexPath:
      /^\/api\/(?:website-builder\/widgets|blog\/articles-to-(?:website-builder-module-widgets|file-storage-module-files))(?:\/[^/]+)?\/?$/i,
    methods: ["GET", "HEAD"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/chats\/[^/]+\/(?:threads\/[^/]+\/)?messages\/?$/i,
    methods: ["GET", "HEAD"],
  },
  {
    regexPath: /^\/api\/rbac\/(?:subjects\/[^/]+\/)?identities(?:\/|$)/i,
    methods: ["GET", "HEAD"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[0-9a-f-]+\/ecommerce-module\/stores\/(?:primary|[0-9a-f-]+)\/conversations\/?$/i,
    methods: ["GET", "HEAD"],
  },
  crmAdminListRoute,
  relationAdminListRoute,
  ...privateCommerceRoutes,
  privateFileOwnershipRoute,
  {
    regexPath: /^\/api\/file-storage\/files(?:\/.*)?$/i,
    methods: ["GET", "HEAD"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/(?:orders|orders-to-products|catalogue-context)\/?$/i,
    methods: ["GET"],
  },
  {
    regexPath:
      /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/orders\/(?:[^/]+\/)?(?:quantity|total)\/?$/i,
    methods: ["GET"],
  },
];
