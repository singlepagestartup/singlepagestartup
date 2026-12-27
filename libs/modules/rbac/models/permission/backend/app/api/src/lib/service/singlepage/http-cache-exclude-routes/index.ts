import {
  type IRouteRule,
  UUID_PATH_SUFFIX_REGEX,
  RBAC_DIAGNOSTICS_READ_PATH,
} from "@sps/shared-utils";

// These reads must reach their controllers even when a Permission allows
// guests. Some validate ownership or session expiry, and others return private
// account, file or financial data. HTTP caching never handles mutations.
export const rbacHttpCacheExcludeRoutes: IRouteRule[] = [
  new RegExp(`^/api/rbac/subjects${UUID_PATH_SUFFIX_REGEX.source}`),
  /^\/api\/rbac\/subjects\/authentication\/me\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/(?:ecommerce-module\/stores\/[^/]+\/)?billing-module\/wallets(?:\/[^/]+(?:\/history)?)?\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/stores\/[^/]+\/(?:billing-module\/wallet-assignments|offers\/[^/]+\/price-history)\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/(?:stores\/[^/]+\/)?orders\/[^/]+\/(?:wallet-options|payments)\/?$/i,
  RBAC_DIAGNOSTICS_READ_PATH,
  /^\/api\/rbac\/subjects\/[^/]+\/blog-module\/publications\/?$/i,
  /^\/api\/rbac\/subjects\/blog-module\/articles\/[^/]+\/private-files\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/blog-module\/articles\/[^/]+\/content\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/file-storage-module\/files\/[^/]+\/content\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/publication-products\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/chats\/[^/]+\/(?:threads\/[^/]+\/)?messages\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/chats\/[^/]+\/threads\/[^/]+\/presence\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/social-module\/profiles\/[^/]+\/chats\/[^/]+\/openrouter\/model-favorites\/?$/i,
  /^\/api\/rbac\/(?:subjects\/[^/]+\/)?identities(?:\/|$)/i,
  /^\/api\/rbac\/subjects-to-identities(?:\/.*)?$/i,
  /^\/api\/rbac\/subjects-to-file-storage-module-files(?:\/.*)?$/i,
  /^\/api\/file-storage\/files(?:\/.*)?$/i,
  /^\/api\/billing\/(?:wallets|transactions|transactions-to-transactions|transactions-to-wallets|invoices|payment-intents|payment-intents-to-(?:invoices|currencies))(?:\/.*)?$/i,
  /^\/api\/ecommerce\/(?:stores-to-billing-module-wallets|orders-to-billing-module-payment-intents-to-billing-module-wallets|orders|orders-to-products|orders-to-billing-module-(?:currencies|payment-intents)|orders-to-file-storage-module-files|stores-to-orders)(?:\/.*)?$/i,
  /^\/api\/rbac\/(?:subjects-to-executions|executions(?:-to-(?:billing-module-transactions|crm-module-tasks-to-stages))?)(?:\/.*)?$/i,
  /^\/api\/rbac\/subjects-to-(?:ecommerce-module-orders|billing-module-(?:payment-intents|transactions|wallets))(?:\/.*)?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/(?:orders|orders-to-products|catalogue-context)\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/orders\/(?:[^/]+\/)?(?:quantity|total)\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/orders\/[^/]+\/work(?:\/artifacts\/[^/]+)?\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/stores\/[^/]+\/conversations\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/stores\/[^/]+\/products(?:\/[^/]+)?\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/ecommerce-module\/stores\/[^/]+\/directories\/(?:categories|attribute-keys|attributes)(?:\/[^/]+)?\/?$/i,
  /^\/api\/rbac\/subjects\/[^/]+\/crm-module\/workspace\/(?:stores|overview|options|orders|order|customers|customer|employees|employee|funnels|funnel|tasks|detail|intake|thread|attachment|artifact)\/?$/,
  /^\/api\/rbac\/subjects\/[^/]+(?:\/stores\/[^/]+)?\/provider-connections\/?$/,
].map((regexPath) => ({ regexPath, methods: ["GET", "HEAD"] }));
