/** Each live Host page has one canonical story. Other states are examples. */
export const hostPages = {
  "/": "framework--default",
  "/.well-known/appspecific/com.chrome.devtools.json":
    "public-pages--dev-tools",
  "/404": "public-pages--not-found",
  "/about": "public-pages--about",
  "/authors": "public-pages--authors",
  "/authors/[social.profiles.id]": "social-module-profile-slug-author--default",
  "/blog": "blog-module-article-find--default",
  "/blog/articles/[blog.articles.slug]": "blog-module-article-slug--default",
  "/blog/categories/[blog.categories.slug]":
    "blog-module-category-slug--default",
  "/blog/new": "public-pages--new-article",
  "/crm/workspace":
    "rbac-module-subject-me-crm-module-store-workspace--default",
  "/crm/workspace/new":
    "rbac-module-subject-me-crm-module-store-workspace--create",
  "/ecommerce": "ecommerce-module-token-find--default",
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
    "blog-module-article-private-slug--default",
  "/framework/modules": "framework-module-find--default",
  "/framework/modules/agent": "framework-module-slug--agent",
  "/framework/modules/analytic": "framework-module-slug--analytic",
  "/framework/modules/billing": "framework-module-slug--billing",
  "/framework/modules/blog": "framework-module-slug--blog",
  "/framework/modules/broadcast": "framework-module-slug--broadcast",
  "/framework/modules/crm": "framework-module-slug--crm",
  "/framework/modules/ecommerce": "framework-module-slug--ecommerce",
  "/framework/modules/file-storage": "framework-module-slug--file-storage",
  "/framework/modules/host": "framework-module-slug--host",
  "/framework/modules/knowledge": "framework-module-slug--knowledge",
  "/framework/modules/notification": "framework-module-slug--notification",
  "/framework/modules/rbac": "framework-module-slug--default",
  "/framework/modules/social": "framework-module-slug--social",
  "/framework/modules/startup": "framework-module-slug--startup",
  "/framework/modules/website-builder":
    "framework-module-slug--website-builder",
  "/framework/services": "framework-service-list--default",
  "/framework/services/[ecommerce.products.slug]":
    "framework-service-detail--default",
  "/materials-processing": "public-pages--materials",
  "/rbac/subject/authentication/email-and-password":
    "rbac-module-subject-me-authentication-select-method-split--default",
  "/rbac/subject/authentication/email-and-password/forgot-password":
    "rbac-module-subject-me-authentication-reset-password--forgot-password",
  "/rbac/subject/authentication/email-and-password/registration":
    "rbac-module-subject-me-authentication-registration-split--default",
  "/rbac/subject/authentication/email-and-password/reset-password":
    "rbac-module-subject-me-authentication-reset-password--default",
  "/rbac/subject/authentication/logout":
    "rbac-module-subject-me-authentication-select-method-split--logged-out",
  "/rbac/subject/authentication/select-method":
    "rbac-module-subject-me-authentication-select-method--default",
  "/rbac/subjects/billing-module/wallets":
    "rbac-module-subject-me-wallet-accounts--default",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]":
    "rbac-module-subject-me-wallet-accounts--balance",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/exchange":
    "rbac-module-subject-me-wallet-accounts--exchange",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/settings":
    "rbac-module-subject-me-wallet-accounts--settings",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transactions":
    "rbac-module-subject-me-wallet-accounts--transactions",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transactions/[billing.transactions.id]":
    "rbac-module-subject-me-wallet-accounts--transaction",
  "/rbac/subjects/billing-module/wallets/[billing.wallets.id]/transfer":
    "rbac-module-subject-me-wallet-accounts--transfer",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets":
    "rbac-module-subject-me-wallet-accounts--company",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]":
    "rbac-module-subject-me-wallet-accounts--company-balance",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/settings":
    "rbac-module-subject-me-wallet-accounts--company-settings",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transactions":
    "rbac-module-subject-me-wallet-accounts--company-transactions",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transactions/[billing.transactions.id]":
    "rbac-module-subject-me-wallet-accounts--company-transaction",
  "/rbac/subjects/ecommerce-module/stores/[ecommerce.stores.id]/billing-module/wallets/[billing.wallets.id]/transfer":
    "rbac-module-subject-me-wallet-accounts--company-transfer",
  "/rbac/subjects/orders": "rbac-module-subject-me-customer-orders--default",
  "/rbac/subjects/orders/[ecommerce.orders.id]":
    "rbac-module-subject-me-customer-orders--detail",
  "/rbac/subjects/publications":
    "rbac-module-subject-me-blog-module-publication-workspace--default",
  "/rbac/subjects/publications/[social.profiles.id]":
    "rbac-module-subject-me-blog-module-publication-workspace--profile",
  "/rbac/subjects/publications/[social.profiles.id]/edit/[blog.articles.id]":
    "rbac-module-subject-me-blog-module-publication-workspace--edit-article",
  "/rbac/subjects/publications/[social.profiles.id]/new":
    "rbac-module-subject-me-blog-module-publication-workspace--new-article",
  "/rbac/subjects/publications/[social.profiles.id]/products":
    "rbac-module-subject-me-blog-module-publication-workspace--products",
  "/rbac/subjects/settings": "rbac-module-subject-me-settings--default",
  "/social/chats": "social-module-chat-list--default",
  "/social/chats/[social.chats.id]": "social-module-chat-list--conversation",
  "/social/chats/[social.chats.id]/threads/[social.threads.id]":
    "social-module-chat-id-thread-id--default",
} as const;
export type HostPath = keyof typeof hostPages;
export const storyPrefix = "modules-host-models-page-singlepage-";
export const adminPath = "/admin/[[...url]]";
export const adminStory = "admin-dashboard--guest";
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
