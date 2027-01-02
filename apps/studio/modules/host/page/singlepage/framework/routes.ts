/** Map Host routes to UI examples. Several routes can share the same presentation. */
export const hostPages = {
  "/": "framework--default",
  "/authors/[social.profiles.id]": "social-module-profile-slug-author--default",
  "/blog": "blog-module-article-find--default",
  "/blog/articles/[blog.articles.slug]": "blog-module-article-slug--default",
  "/blog/categories/[blog.categories.slug]":
    "blog-module-category-slug--default",
  "/crm/workspace":
    "rbac-module-subject-me-crm-module-store-workspace--default",
  "/crm/workspace/new":
    "rbac-module-subject-me-crm-module-store-workspace--create",
  "/ecommerce": "ecommerce-module-product-slug--deposit",
  "/ecommerce/categories/[ecommerce.categories.slug]":
    "ecommerce-module-category-slug--default",
  "/ecommerce/products/[ecommerce.products.slug]":
    "ecommerce-module-product-slug--default",
  "/ecommerce/stores/[ecommerce.stores.slug]":
    "rbac-module-subject-me-crm-module-store-workspace--overview",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm":
    "rbac-module-subject-me-crm-module-store-workspace--tasks",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels":
    "rbac-module-subject-me-crm-module-store-workspace--funnels",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels/[crm.funnels.slug]":
    "rbac-module-subject-me-crm-module-store-workspace--funnel-edit",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels/new":
    "rbac-module-subject-me-crm-module-store-workspace--funnel-create",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm/tasks/[crm.tasks.id]":
    "rbac-module-subject-me-crm-module-store-workspace--task-detail",
  "/ecommerce/stores/[ecommerce.stores.slug]/crm/tasks/new":
    "rbac-module-subject-me-crm-module-store-workspace--task-create",
  "/ecommerce/stores/[ecommerce.stores.slug]/customers":
    "rbac-module-subject-me-crm-module-store-workspace--customers",
  "/ecommerce/stores/[ecommerce.stores.slug]/customers/[rbac.subjects.id]":
    "rbac-module-subject-me-crm-module-store-workspace--customer-detail",
  "/ecommerce/stores/[ecommerce.stores.slug]/employees":
    "rbac-module-subject-me-crm-module-store-workspace--employees",
  "/ecommerce/stores/[ecommerce.stores.slug]/employees/[rbac.subjects.id]":
    "rbac-module-subject-me-crm-module-store-workspace--employee-detail",
  "/ecommerce/stores/[ecommerce.stores.slug]/employees/new":
    "rbac-module-subject-me-crm-module-store-workspace--employee-create",
  "/ecommerce/stores/[ecommerce.stores.slug]/orders":
    "rbac-module-subject-me-crm-module-store-workspace--orders",
  "/ecommerce/stores/[ecommerce.stores.slug]/orders/[ecommerce.orders.id]":
    "rbac-module-subject-me-crm-module-store-workspace--order-detail",
  "/ecommerce/stores/[ecommerce.stores.slug]/products":
    "rbac-module-subject-me-crm-module-store-workspace--products",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/[ecommerce.products.id]":
    "rbac-module-subject-me-crm-module-store-workspace--product-detail",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/[ecommerce.products.id]/edit":
    "rbac-module-subject-me-crm-module-store-workspace--product-edit",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/attribute-keys":
    "rbac-module-subject-me-crm-module-store-workspace--attribute-keys",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/attributes":
    "rbac-module-subject-me-crm-module-store-workspace--attributes",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/categories":
    "rbac-module-subject-me-crm-module-store-workspace--categories",
  "/ecommerce/stores/[ecommerce.stores.slug]/products/new":
    "rbac-module-subject-me-crm-module-store-workspace--product-create",
  "/ecommerce/stores/[ecommerce.stores.slug]/settings":
    "rbac-module-subject-me-crm-module-store-workspace--settings",
  "/framework/blog/articles/[blog.articles.slug]":
    "blog-module-article-slug--default",
  "/framework/modules": "blog-module-article-find--default",
  "/framework/modules/agent": "blog-module-article-slug--default",
  "/framework/modules/analytic": "blog-module-article-slug--default",
  "/framework/modules/billing": "blog-module-article-slug--default",
  "/framework/modules/blog": "blog-module-article-slug--default",
  "/framework/modules/broadcast": "blog-module-article-slug--default",
  "/framework/modules/crm": "blog-module-article-slug--default",
  "/framework/modules/ecommerce": "blog-module-article-slug--default",
  "/framework/modules/file-storage": "blog-module-article-slug--default",
  "/framework/modules/host": "blog-module-article-slug--default",
  "/framework/modules/knowledge": "blog-module-article-slug--default",
  "/framework/modules/notification": "blog-module-article-slug--default",
  "/framework/modules/rbac": "blog-module-article-slug--default",
  "/framework/modules/social": "blog-module-article-slug--default",
  "/framework/modules/startup": "blog-module-article-slug--default",
  "/framework/modules/website-builder": "blog-module-article-slug--default",
  "/framework/services": "ecommerce-module-product-find--default",
  "/framework/services/[ecommerce.products.slug]":
    "ecommerce-module-product-slug--service",
  "/rbac/subject/authentication/email-and-password":
    "rbac-module-subject-me-authentication-select-method--default",
  "/rbac/subject/authentication/email-and-password/forgot-password":
    "rbac-module-subject-me-authentication-reset-password--forgot-password",
  "/rbac/subject/authentication/email-and-password/registration":
    "rbac-module-subject-me-authentication-registration-split--default",
  "/rbac/subject/authentication/email-and-password/reset-password":
    "rbac-module-subject-me-authentication-reset-password--default",
  "/rbac/subject/authentication/select-method":
    "rbac-module-subject-me-authentication-select-method--default",
  "/rbac/subjects/billing-module/wallets":
    "rbac-module-subject-me-money--default",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]":
    "rbac-module-subject-me-money--balance",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/exchange":
    "rbac-module-subject-me-money--exchange",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/settings":
    "rbac-module-subject-me-money--settings",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transactions":
    "rbac-module-subject-me-money--transactions",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transactions/[billing.transactions.id]":
    "rbac-module-subject-me-money--transaction",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transfer":
    "rbac-module-subject-me-money--transfer",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets":
    "rbac-module-subject-me-crm-module-store-workspace--company",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]":
    "rbac-module-subject-me-crm-module-store-workspace--company-balance",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/settings":
    "rbac-module-subject-me-crm-module-store-workspace--company-settings",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transactions":
    "rbac-module-subject-me-crm-module-store-workspace--company-transactions",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transactions/[billing.transactions.id]":
    "rbac-module-subject-me-crm-module-store-workspace--company-transaction",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transfer":
    "rbac-module-subject-me-crm-module-store-workspace--company-transfer",
  "/rbac/subjects/orders": "rbac-module-subject-me-customer-orders--default",
  "/rbac/subjects/orders/[ecommerce.orders.id]":
    "rbac-module-subject-me-customer-orders--detail",
  "/rbac/subjects/publications":
    "rbac-module-subject-me-blog-module-publication-workspace--default",
  "/rbac/subjects/publications/[social.profiles.id]":
    "rbac-module-subject-me-blog-module-publication-workspace--default",
  "/rbac/subjects/publications/[social.profiles.id]/edit/[blog.articles.id]":
    "rbac-module-subject-me-blog-module-publication-editor--default",
  "/rbac/subjects/publications/[social.profiles.id]/new":
    "rbac-module-subject-me-blog-module-publication-editor--new",
  "/rbac/subjects/publications/[social.profiles.id]/products":
    "rbac-module-subject-me-crm-module-store-workspace--default",
  "/rbac/subjects/settings": "rbac-module-subject-me-settings--default",
  "/social/chats": "social-module-chat-list--default",
  "/social/chats/[social.chats.id]": "social-module-chat-list--conversation",
  "/social/chats/[social.chats.id]/threads/[social.threads.id]":
    "social-module-chat-id-thread-id--default",
} as const;

const moneyRoot = "/rbac/subjects/money";
const walletRoot = moneyRoot + "/[billing.wallets.id]";
const billingWallets = "/rbac/subjects/billing-module/wallets";

export const moneyPaths = {
  list: moneyRoot,
  balance: walletRoot,
  transactions: walletRoot + "/transactions",
  transaction: walletRoot + "/transactions/[billing.transactions.id]",
  exchange: walletRoot + "/exchange",
  settings: walletRoot + "/settings",
  transfer: walletRoot + "/transfer",
} as const;

// Reuse the Host wallet routes and keep the original Studio bookmarks working.
export function billingPath(path: string) {
  if (path === moneyRoot || path === moneyRoot + "/wallets")
    return billingWallets;
  if (!path.startsWith(moneyRoot + "/")) return path;
  const suffix = path.slice(moneyRoot.length);
  return (
    billingWallets +
    (/^\/(transactions|transfer|settings|exchange)(?:\/|$)/.test(suffix)
      ? "/[billing.wallets.id]"
      : "") +
    suffix
  );
}

export const profilePages = {
  "/rbac/subjects/settings/sign-in":
    "rbac-module-subject-me-settings--sign-in-methods",
  "/rbac/subjects/settings/purchases": hostPages["/rbac/subjects/orders"],
  "/rbac/subjects/settings/privacy": "rbac-module-subject-me-settings--privacy",
} as const;

export const checkoutPages = {
  "/checkout":
    "rbac-module-subject-me-ecommerce-module-order-checkout--default",
  "/checkout/payment":
    "rbac-module-subject-me-ecommerce-module-order-checkout-payment--default",
  "/checkout/confirmation":
    "rbac-module-subject-me-ecommerce-module-order-checkout-confirmation--default",
} as const;
export type HostPath = keyof typeof hostPages;
export const storyPrefix = "modules-host-models-page-singlepage-";
export const adminStory = "admin-dashboard--default";
export function storyHref(story: string) {
  return `/?path=/story/${storyPrefix}${story}`;
}

// Match literal parts before parameters even when a parent segment is dynamic.
const patterns = (Object.keys(hostPages) as HostPath[])
  .filter((path) => path.includes("["))
  .map((path) => ({
    path,
    segments: path.split("/"),
    params: path.split("[").length - 1,
  }))
  .sort((a, b) => a.params - b.params);

export function matchHostPage(pathname: string): HostPath | undefined {
  pathname = billingPath(pathname);
  if (Object.hasOwn(hostPages, pathname)) return pathname as HostPath;
  const parts = pathname.split("/");
  return patterns.find(
    ({ segments }) =>
      segments.length === parts.length &&
      segments.every((part, index) =>
        part.startsWith("[") ? Boolean(parts[index]) : part === parts[index],
      ),
  )?.path;
}
