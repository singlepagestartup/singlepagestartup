import { type IRouteRule, UUID_PATH_SUFFIX_REGEX } from "@sps/shared-utils";
import {
  controllerGuardedRoutes,
  privateArticleFileSettingsRoute,
  publicationRoutes,
  transactionReceiptRoute,
  privateCommerceRoutes,
  privateFileOwnershipRoute,
  providerIdentityAdminListRoute,
} from "./sensitive-routes";

export const rbacHttpCacheExcludeRoutes: IRouteRule[] = [
  ...controllerGuardedRoutes,
  {
    regexPath: new RegExp(
      `^/api/rbac/subjects${UUID_PATH_SUFFIX_REGEX.source}`,
    ),
    methods: ["GET", "HEAD"],
  },
  {
    // The session reader validates token expiry inside its handler.
    regexPath: /^\/api\/rbac\/subjects\/authentication\/me\/?$/i,
    methods: ["GET", "HEAD"],
  },
  ...publicationRoutes,
  privateArticleFileSettingsRoute,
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
  transactionReceiptRoute,
  providerIdentityAdminListRoute,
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
