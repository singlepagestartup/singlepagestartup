/**
 * BDD Suite: Protected HTTP cache exclusions.
 * Given: a protected route and a public route.
 * When: the response cache matches the request path and method.
 * Then: sensitive reads bypass the cache without changing unrelated requests.
 */
import { RouteMatcher } from "@sps/shared-utils";
import { rbacHttpCacheExcludeRoutes } from "./http-cache-exclude-routes";

const matcher = new RouteMatcher(rbacHttpCacheExcludeRoutes);
const subject = "/api/rbac/subjects/3f2504e0-4f89-11d3-9a0c-0305e82c3301";
const commerce = `${subject}/ecommerce-module`;
const crm = `${subject}/crm-module/workspace`;

it.each(["GET", "HEAD"])(
  "bypasses the HTTP cache for %s /populate",
  (method) => {
    for (const collection of [
      "/api/blog/articles",
      "/api/ecommerce/orders-to-products",
    ]) {
      expect(matcher.matches(`${collection}/populate`, method)).toBe(true);
      expect(matcher.matches(`${collection}/populate/`, method)).toBe(true);
    }
  },
);

it.each([
  subject,
  "/api/rbac/subjects/authentication/me",
  "/api/rbac/subjects/website-builder-module/protected-widgets",
  "/api/rbac/subjects/website-builder-module/protected-widgets/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/rbac/subjects/blog-module/articles/3f2504e0-4f89-11d3-9a0c-0305e82c3301/private-files",
  "/api/rbac/subjects/blog-module/articles/3f2504e0-4f89-11d3-9a0c-0305e82c3301/private-widgets",
  "/api/rbac/subjects/me/blog-module/articles/3f2504e0-4f89-11d3-9a0c-0305e82c3301/private-widgets",
  "/api/rbac/subjects/me/blog-module/articles/3f2504e0-4f89-11d3-9a0c-0305e82c3301/private-files",
  "/api/blog/articles-to-file-storage-module-files",
  "/api/blog/articles-to-file-storage-module-files/count",
  "/api/blog/articles-to-file-storage-module-files/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/website-builder/widgets",
  "/api/website-builder/widgets/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/blog/articles-to-website-builder-module-widgets/count",
  `${subject}/social-module/profiles/profile-id/chats/chat-id/messages`,
  `${subject}/social-module/profiles/profile-id/chats/chat-id/threads/thread-id/messages`,
  `${subject}/social-module/profiles/profile-id/chats/chat-id/openrouter/model-favorites`,
  `${subject}/blog-module/articles/article-id/content`,
  `${crm}/overview`,
  `${crm}/orders`,
  `${crm}/order`,
  `${crm}/customers`,
  `${crm}/customer`,
  `${crm}/employees`,
  `${crm}/employee`,
  `${crm}/thread`,
  `${crm}/attachment`,
  `${crm}/artifact`,
  "/api/billing/invoices",
  "/api/billing/payment-intents",
  "/api/ecommerce/orders",
  "/api/rbac/subjects-to-ecommerce-module-orders",
  "/api/rbac/subjects-to-file-storage-module-files",
  "/api/rbac/subjects-to-billing-module-transactions/admin-records",
  "/api/rbac/executions/admin-records",
  "/api/rbac/subjects-to-executions/admin-records",
  "/api/rbac/executions-to-billing-module-transactions/admin-records",
  "/api/rbac/executions-to-crm-module-tasks-to-stages/admin-records",
  "/api/rbac/executions-to-social-module-messages/admin-records",
  "/api/billing/transactions-to-currencies/admin-records",
  "/api/billing/transactions-to-transactions/admin-records",
  "/api/billing/transactions/admin-records",
  "/api/billing/transactions-to-wallets/admin-records",
  "/api/billing/wallets-to-currencies/admin-records",
  "/api/ecommerce/orders-to-billing-module-transactions/admin-records",
  "/api/rbac/subjects-to-crm-module-tasks/admin-records",
  "/api/rbac/subjects-to-identities/admin-records",
  "/api/rbac/subjects-to-social-module-chats/admin-records",
  "/api/social/chats-to-crm-module-tasks/admin-records",
  "/api/social/chats-to-ecommerce-module-orders/admin-records",
  "/api/billing/wallets/admin-records",
  "/api/billing/wallets/admin-records/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "/api/ecommerce/stores-to-billing-module-wallets/admin-records",
  "/api/rbac/subjects-to-billing-module-wallets/admin-records",
  "/api/ecommerce/orders-to-billing-module-payment-intents-to-billing-module-wallets/admin-records",
  `${commerce}/catalogue-context`,
  `${commerce}/orders-to-products`,
  `${commerce}/orders`,
  `${commerce}/orders/quantity`,
  `${commerce}/orders/total`,
  `${commerce}/orders/order-id/quantity`,
  `${commerce}/orders/order-id/total`,
])("bypasses the HTTP cache for GET %s", (path) => {
  expect(matcher.matches(path, "GET")).toBe(true);
});

it("bypasses the HTTP cache for task result file headers", () => {
  expect(matcher.matches(`${crm}/artifact`, "HEAD")).toBe(true);
});

it.each([
  ["/api/ecommerce/products", "GET"],
  [`${commerce}/other`, "GET"],
  [`${commerce}/orders/order-id/total/extra`, "GET"],
  [`${commerce}/orders`, "POST"],
  ["/api/website-builder/widgets-to-features", "GET"],
  ["/api/blog/articles", "GET"],
  ["/api/blog/articles/populate", "POST"],
  ["/api/blog/articles/populate/extra", "GET"],
])("leaves %s (%s) outside the RBAC cache exclusions", (path, method) => {
  expect(matcher.matches(path, method)).toBe(false);
});

it.each(["GET", "HEAD"])("never caches %s of a role or chat file", (method) => {
  const fileId = "9131b327-24f3-484b-8c77-a4380f7d8c02";
  for (const prefix of [subject, "/api/rbac/subjects/me"]) {
    expect(
      matcher.matches(
        `${prefix}/file-storage-module/files/${fileId}/content`,
        method,
      ),
    ).toBe(true);
  }
});

it.each(["GET", "HEAD"] as const)(
  "bypasses shared caches for %s publication reads",
  (method) => {
    const profile = "2f0d0a4b-25af-43d6-a6f2-5a425784895c";
    for (const path of [
      `${subject}/blog-module/publications`,
      `${subject}/social-module/profiles/${profile}/publication-products`,
    ]) {
      expect(matcher.matches(path, method)).toBe(true);
    }
  },
);
